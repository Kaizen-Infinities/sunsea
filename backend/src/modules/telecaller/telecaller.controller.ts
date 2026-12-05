import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiResponse } from "../../utils/ApiResponse";
import { ApiError } from "../../utils/ApiError";
import { prisma } from "../../config/prisma";
import { getIO } from "../../socket/socket";
import telecallerService from "./telecaller.service";
import {
  createTelecallerSchema,
  updateTelecallerSchema,
  allocateCustomersSchema,
  removeCustomersSchema,
  createCallLogSchema,
  createBulkCallsSchema,
  updateCallLogSchema,
  createFollowUpSchema,
  completeFollowUpSchema,
} from "./telecaller.validation";

async function getCompanyId(req: Request): Promise<string> {
  const passedId = (req as any).companyId || (req.user as any)?.companyId;
  if (passedId) return String(passedId);

  const company = await prisma.company.findFirst({ select: { id: true } });
  if (!company) throw new ApiError(500, "Internal Server Error: No company found in the system");
  return company.id;
}

function getParam(req: Request, key = "id"): string {
  const val = req.params[key];
  if (!val) throw new ApiError(400, `${key} parameter is required`);
  return Array.isArray(val) ? val[0] : String(val);
}

function checkIsSuperAdmin(req: Request): boolean {
  const user = req.user as any;
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (user.userId && String(user.userId).startsWith("admin_")) return true;
  return false;
}

function getAuditContext(req: Request) {
  const user = req.user as any;
  const isAdmin = checkIsSuperAdmin(req);
  return {
    userId: !isAdmin && user?.userId ? String(user.userId) : null,
    adminId: isAdmin && user?.id ? BigInt(user.id) : null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
  };
}

async function resolveScope(req: Request, companyId: string) {
  const isSuperAdmin = checkIsSuperAdmin(req);
  if (isSuperAdmin) {
    const requestedTcId =
      typeof req.query.telecallerId === "string"
        ? req.query.telecallerId
        : typeof req.body?.telecallerId === "string"
          ? req.body.telecallerId
          : "all";
    return { isSuperAdmin: true, telecallerId: requestedTcId };
  }

  let rawEmpId = (req.user as any)?.employeeId;
  if (!rawEmpId && (req.user as any)?.userId) {
    const dbUser = await prisma.user.findUnique({
      where: { userId: String((req.user as any).userId) },
      select: { employeeId: true },
    });
    rawEmpId = dbUser?.employeeId ?? null;
  }

  if (!rawEmpId) {
    throw new ApiError(403, "Access Denied: No employee profile linked to your account");
  }

  const tcId = await telecallerService.resolveTelecallerIdForEmployee(companyId, BigInt(rawEmpId));
  if (!tcId) {
    throw new ApiError(403, "Access Denied: Your account is not registered as an active Telecaller");
  }

  return { isSuperAdmin: false, telecallerId: tcId };
}

export class TelecallerController {
  getNextCode = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const telecallerCode = await telecallerService.getNextCode(companyId);
    return res.status(200).json(new ApiResponse("Next telecaller code fetched", { telecallerCode }));
  });

  getAll = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const result = await telecallerService.getAll(companyId, {
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
    });
    return res.status(200).json(new ApiResponse("Telecallers fetched successfully", result));
  });

  getById = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const result = await telecallerService.getById(id, companyId);
    return res.status(200).json(new ApiResponse("Telecaller details fetched", result));
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const validated = createTelecallerSchema.parse(req.body);
    const result = await telecallerService.create(companyId, validated, getAuditContext(req));
    try {
      getIO().emit("telecaller:created", result);
    } catch {}
    return res.status(201).json(new ApiResponse("Telecaller created successfully", result));
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const validated = updateTelecallerSchema.parse(req.body);
    const result = await telecallerService.update(id, companyId, validated, getAuditContext(req));
    try {
      getIO().emit("telecaller:updated", result);
    } catch {}
    return res.status(200).json(new ApiResponse("Telecaller updated successfully", result));
  });

  delete = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const result = await telecallerService.delete(id, companyId, getAuditContext(req));
    try {
      getIO().emit("telecaller:deleted", { id });
    } catch {}
    return res.status(200).json(new ApiResponse("Telecaller deleted successfully", result));
  });

  getAllocatedCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const result = await telecallerService.getAllocatedCustomers(id, companyId, {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    });
    return res.status(200).json(new ApiResponse("Allocated customers fetched", result));
  });

  getAvailableCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const result = await telecallerService.getAvailableCustomers(id, companyId, {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    });
    return res.status(200).json(new ApiResponse("Available customers fetched", result));
  });

  allocateCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const { customerIds } = allocateCustomersSchema.parse(req.body);
    const result = await telecallerService.allocateCustomers(id, companyId, customerIds, getAuditContext(req));
    try {
      getIO().emit("telecaller:updated", { id });
    } catch {}
    return res.status(200).json(new ApiResponse("Customers allocated successfully", result));
  });

  removeCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParam(req, "id");
    const { customerIds } = removeCustomersSchema.parse(req.body);
    const result = await telecallerService.removeCustomers(id, companyId, customerIds, getAuditContext(req));
    try {
      getIO().emit("telecaller:updated", { id });
    } catch {}
    return res.status(200).json(new ApiResponse("Customers removed successfully", result));
  });

  getMyCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const result = await telecallerService.getMyCustomers(companyId, scope.telecallerId, search);
    return res.status(200).json(new ApiResponse("Assigned customers fetched", result));
  });

  getCalls = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const result = await telecallerService.getCalls(companyId, {
      telecallerId: scope.telecallerId,
      customerId: typeof req.query.customerId === "string" ? req.query.customerId : undefined,
      callStatus: typeof req.query.callStatus === "string" ? req.query.callStatus : undefined,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
    });
    return res.status(200).json(new ApiResponse("Call logs fetched successfully", result));
  });

  getCustomerHistory = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const customerId = getParam(req, "customerId");
    const result = await telecallerService.getCustomerHistory(companyId, customerId, scope.telecallerId);
    return res.status(200).json(new ApiResponse("Customer call history fetched", result));
  });

  createCall = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const validated = createCallLogSchema.parse(req.body);

    const targetTelecallerId = scope.isSuperAdmin
      ? validated.telecallerId || (scope.telecallerId !== "all" ? scope.telecallerId : "")
      : scope.telecallerId;

    if (!targetTelecallerId) {
      throw new ApiError(400, "Telecaller ID is required to log a call");
    }

    const result = await telecallerService.createCall(
      companyId,
      targetTelecallerId,
      validated,
      scope.isSuperAdmin,
      getAuditContext(req)
    );

    try {
      getIO().emit("telecaller:callLogged", result);
      if (result.createdFollowUp || validated.followUpIdToResolve) {
        getIO().emit("telecaller:followUpUpdated", { customerId: validated.customerId });
      }
    } catch {}

    return res.status(201).json(new ApiResponse("Call logged successfully", result));
  });

  createBulkCalls = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const validated = createBulkCallsSchema.parse(req.body);

    const targetTelecallerId = scope.isSuperAdmin
      ? validated.telecallerId || (scope.telecallerId !== "all" ? scope.telecallerId : "")
      : scope.telecallerId;

    if (!targetTelecallerId) {
      throw new ApiError(400, "Please select a Telecaller");
    }

    const result = await telecallerService.createBulkCalls(
      companyId,
      targetTelecallerId,
      validated,
      getAuditContext(req)
    );

    try {
      getIO().emit("telecaller:callLogged", result);
      getIO().emit("telecaller:followUpUpdated", { bulk: true });
    } catch {}

    return res.status(201).json(new ApiResponse(`${result.count} call(s) saved successfully`, result));
  });

  updateCall = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const callId = getParam(req, "callId");
    const validated = updateCallLogSchema.parse(req.body);

    const result = await telecallerService.updateCall(
      companyId,
      callId,
      scope.telecallerId === "all" ? null : scope.telecallerId,
      scope.isSuperAdmin,
      validated,
      getAuditContext(req)
    );

    try {
      getIO().emit("telecaller:callLogged", result);
    } catch {}

    return res.status(200).json(new ApiResponse("Call log updated successfully", result));
  });

  getFollowUps = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const tab = (typeof req.query.tab === "string" ? req.query.tab : "pending") as
      | "pending"
      | "completed"
      | "overdue"
      | "all";

    const result = await telecallerService.getFollowUps(companyId, {
      telecallerId: scope.telecallerId,
      tab,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    });
    return res.status(200).json(new ApiResponse("Follow-ups fetched successfully", result));
  });

  createFollowUp = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const validated = createFollowUpSchema.parse(req.body);

    const targetTelecallerId = scope.isSuperAdmin
      ? validated.telecallerId || (scope.telecallerId !== "all" ? scope.telecallerId : "")
      : scope.telecallerId;

    if (!targetTelecallerId) {
      throw new ApiError(400, "Telecaller ID is required");
    }

    const result = await telecallerService.createFollowUp(
      companyId,
      targetTelecallerId,
      validated,
      getAuditContext(req)
    );

    try {
      getIO().emit("telecaller:followUpUpdated", result);
    } catch {}

    return res.status(201).json(new ApiResponse("Follow-up scheduled successfully", result));
  });

  completeFollowUp = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const followUpId = getParam(req, "followUpId");
    const validated = completeFollowUpSchema.parse(req.body || {});

    const result = await telecallerService.completeFollowUp(
      companyId,
      followUpId,
      scope.telecallerId === "all" ? null : scope.telecallerId,
      scope.isSuperAdmin,
      validated,
      getAuditContext(req)
    );

    try {
      getIO().emit("telecaller:followUpUpdated", result);
    } catch {}

    return res.status(200).json(new ApiResponse("Follow-up marked as completed", result));
  });

  getDashboard = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const result = await telecallerService.getDashboard(companyId, {
      telecallerId: scope.telecallerId,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
      isSuperAdmin: scope.isSuperAdmin,
    });
    return res.status(200).json(new ApiResponse("Telecaller dashboard fetched", result));
  });

  getReports = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const scope = await resolveScope(req, companyId);
    const result = await telecallerService.getReports(companyId, {
      telecallerId: scope.telecallerId,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
      callStatus: typeof req.query.callStatus === "string" ? req.query.callStatus : undefined,
      followUpStatus: typeof req.query.followUpStatus === "string" ? req.query.followUpStatus : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    });
    return res.status(200).json(new ApiResponse("Telecaller report fetched", result));
  });
}

export const telecallerController = new TelecallerController();
export default telecallerController;
