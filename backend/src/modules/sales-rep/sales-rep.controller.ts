import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiResponse } from "../../utils/ApiResponse";
import { ApiError } from "../../utils/ApiError";
import { prisma } from "../../config/prisma";
import { getIO } from "../../socket/socket";
import { saveFile } from "../../services/storage";
import salesRepService from "./sales-rep.service";
import {
  createSalesRepSchema,
  updateSalesRepSchema,
  allocateCustomersSchema,
  removeCustomersSchema,
  saveDailyEntriesSchema,
  recordHandoverSchema,
  createReminderSchema,
  updateChequeStatusSchema,
} from "./sales-rep.validation";

async function getCompanyId(req: Request): Promise<string> {
  const passedId = (req as any).companyId || (req.user as any)?.companyId;
  if (passedId) {
    return String(passedId);
  }

  const company = await prisma.company.findFirst({
    select: { id: true },
  });

  if (!company) {
    throw new ApiError(500, "Internal Server Error: No company found in the system");
  }

  return company.id;
}

function getParamId(req: Request): string {
  const { id } = req.params;
  if (!id) {
    throw new ApiError(400, "ID parameter is required");
  }
  return Array.isArray(id) ? id[0] : String(id);
}

export class SalesRepController {
  getNextCode = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const code = await salesRepService.getNextRepCode(companyId);
    return res.status(200).json(new ApiResponse("Next code fetched", { repCode: code }));
  });

  getCustomersByAreas = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const areasParam = req.query.areas;
    let areas: string[] = [];
    if (typeof areasParam === "string") {
      areas = areasParam.split(",").map((s) => s.trim()).filter(Boolean);
    } else if (Array.isArray(areasParam)) {
      areas = areasParam.map((s) => String(s).trim()).filter(Boolean);
    }

    const query = {
      areas,
      city: typeof req.query.city === "string" ? req.query.city : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    };

    const result = await salesRepService.getCustomersByAreas(companyId, query);
    return res.status(200).json(new ApiResponse("Customers by areas fetched", result));
  });

  getAll = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const query = {
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      region: typeof req.query.region === "string" ? req.query.region : undefined,
      sortBy: typeof req.query.sortBy === "string" ? req.query.sortBy : undefined,
      sortOrder: typeof req.query.sortOrder === "string" ? (req.query.sortOrder as any) : undefined,
    };
    const result = await salesRepService.getAll(companyId, query);
    return res.status(200).json(new ApiResponse("Sales reps fetched successfully", result));
  });

  getById = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const result = await salesRepService.getById(id, companyId);
    return res.status(200).json(new ApiResponse("Sales rep details fetched", result));
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const validatedData = createSalesRepSchema.parse(req.body);
    const result = await salesRepService.create(companyId, validatedData);
    try {
      getIO().emit("salesRep:created", result);
    } catch {}
    return res.status(201).json(new ApiResponse("Sales rep created successfully", result));
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const validatedData = updateSalesRepSchema.parse(req.body);
    const result = await salesRepService.update(id, companyId, validatedData);
    try {
      getIO().emit("salesRep:updated", result);
    } catch {}
    return res.status(200).json(new ApiResponse("Sales rep updated successfully", result));
  });

  delete = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const result = await salesRepService.delete(id, companyId);
    try {
      getIO().emit("salesRep:deleted", { id });
    } catch {}
    return res.status(200).json(new ApiResponse("Sales rep deleted successfully", result));
  });

  getAllocatedCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const query = {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      city: typeof req.query.city === "string" ? req.query.city : undefined,
    };
    const result = await salesRepService.getAllocatedCustomers(id, companyId, query);
    return res.status(200).json(new ApiResponse("Allocated customers fetched", result));
  });

  getAvailableCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const query = {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      city: typeof req.query.city === "string" ? req.query.city : undefined,
      onlyAssignedAreas: req.query.onlyAssignedAreas === "true",
    };
    const result = await salesRepService.getAvailableCustomers(id, companyId, query);
    return res.status(200).json(new ApiResponse("Available customers fetched", result));
  });

  allocateCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const { customerIds } = allocateCustomersSchema.parse(req.body);
    const result = await salesRepService.allocateCustomers(id, companyId, customerIds);
    try {
      getIO().emit("salesRep:updated", { id });
    } catch {}
    return res.status(200).json(new ApiResponse("Customers allocated successfully", result));
  });

  removeCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const { customerIds } = removeCustomersSchema.parse(req.body);
    const result = await salesRepService.removeCustomers(id, companyId, customerIds);
    try {
      getIO().emit("salesRep:updated", { id });
    } catch {}
    return res.status(200).json(new ApiResponse("Customers removed successfully", result));
  });

  getMyCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const rawEmpId = (req.user as any)?.employeeId;
    const employeeId = rawEmpId ? BigInt(rawEmpId) : null;
    const salesRepId = typeof req.query.salesRepId === "string" ? req.query.salesRepId : undefined;

    const result = await salesRepService.getCustomersForSalesRepOrEmployee(companyId, employeeId, salesRepId);
    return res.status(200).json(new ApiResponse("My customers fetched", result));
  });

  getCollectionEntries = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const paymentMode = typeof req.query.paymentMode === "string" ? req.query.paymentMode : undefined;
    const result = await salesRepService.getCollectionEntries(companyId, id, paymentMode);
    return res.status(200).json(new ApiResponse("Collection entries fetched successfully", result));
  });

  getDailyEntries = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const date = typeof req.query.date === "string" ? req.query.date : new Date().toISOString().split("T")[0];
    const result = await salesRepService.getDailyEntries(companyId, id, date);
    return res.status(200).json(new ApiResponse("Daily entries fetched successfully", result));
  });

  uploadChequePhoto = asyncHandler(async (req: Request, res: Response) => {
    if (!req.file?.buffer) {
      throw new ApiError(400, "Please upload a valid cheque photo (JPG, PNG, or WEBP)");
    }
    const ext = req.file.mimetype.split("/")[1] || "jpg";
    const saved = await saveFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname || `cheque-${Date.now()}.${ext}`,
      mimetype: req.file.mimetype,
      folder: "cheques",
    });
    return res.status(200).json(new ApiResponse("Cheque photo uploaded successfully", saved));
  });

  saveDailyEntries = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const userId = (req.user as any)?.userId || (req.user as any)?.id || null;
    const validatedData = saveDailyEntriesSchema.parse(req.body);
    const result = await salesRepService.saveDailyEntries(companyId, id, validatedData, userId);
    try {
      getIO().emit("salesRep:dailyEntryUpdated", { salesRepId: id, date: validatedData.date });
      getIO().emit("voucher:created", { source: "salesRepCollection" });
      getIO().emit("payment:created", { source: "salesRepCollection" });
      getIO().emit("accountLedger:updated", { source: "salesRepCollection" });
      getIO().emit("customer:updated", { source: "salesRepCollection" });
    } catch {}
    return res.status(200).json(new ApiResponse("Daily entries saved successfully", result));
  });

  deleteDailyEntry = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const entryId = Array.isArray(req.params.entryId) ? req.params.entryId[0] : String(req.params.entryId);
    const result = await salesRepService.deleteDailyEntry(companyId, id, entryId);
    try {
      getIO().emit("salesRep:dailyEntryUpdated", { salesRepId: id, entryId });
      getIO().emit("voucher:deleted", { source: "salesRepCollection" });
      getIO().emit("accountLedger:updated", { source: "salesRepCollection" });
      getIO().emit("customer:updated", { source: "salesRepCollection" });
    } catch {}
    return res.status(200).json(new ApiResponse("Daily entry deleted successfully", result));
  });

  getReminders = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const repId = typeof req.params.id === "string" 
      ? req.params.id 
      : (typeof req.query.repId === "string" ? req.query.repId : undefined);
    const query = {
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    };
    const result = await salesRepService.getReminders(companyId, repId, query);
    return res.status(200).json(new ApiResponse("Reminders fetched successfully", result));
  });

  createReminder = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const validated = createReminderSchema.parse(req.body);
    const result = await salesRepService.createReminder(companyId, validated);
    try {
      getIO().emit("salesRep:reminderCreated", result);
    } catch {}
    return res.status(201).json(new ApiResponse("Reminder created successfully", result));
  });

  resolveReminder = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const entryId = Array.isArray(req.params.entryId) ? req.params.entryId[0] : String(req.params.entryId);
    const result = await salesRepService.resolveReminder(companyId, entryId);
    try {
      getIO().emit("salesRep:reminderResolved", { entryId });
    } catch {}
    return res.status(200).json(new ApiResponse("Reminder marked as resolved", result));
  });

  getChequeTransfers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const query = {
      salesRepId: typeof req.query.salesRepId === "string" ? req.query.salesRepId : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 25,
    };
    const result = await salesRepService.getChequeTransfers(companyId, query);
    return res.status(200).json(new ApiResponse("Cheque transfers fetched successfully", result));
  });

  updateChequeStatus = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const entryId = Array.isArray(req.params.entryId) ? req.params.entryId[0] : String(req.params.entryId);
    const validated = updateChequeStatusSchema.parse(req.body);
    const result = await salesRepService.updateChequeStatus(companyId, entryId, validated);
    try {
      getIO().emit("salesRep:chequeUpdated", { entryId, status: validated.status });
      getIO().emit("salesRep:dailyEntryUpdated", { entryId });
    } catch {}
    return res.status(200).json(new ApiResponse("Cheque status updated successfully", result));
  });

  getInHandBalance = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const result = await salesRepService.getInHandBalance(companyId, id);
    return res.status(200).json(new ApiResponse("In-hand balance fetched successfully", result));
  });

  recordHandover = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const id = getParamId(req);
    const validatedData = recordHandoverSchema.parse(req.body);
    const userId = (req.user as any)?.id ? String((req.user as any).id) : null;
    const result = await salesRepService.recordHandover(companyId, id, validatedData, userId);
    try {
      getIO().emit("salesRep:handoverRecorded", { salesRepId: id, voucher: result.voucher });
      getIO().emit("voucher:created", { source: "salesRepHandover" });
      getIO().emit("accountLedger:updated", { source: "salesRepHandover" });
    } catch {}
    return res.status(200).json(new ApiResponse(result.message, result));
  });
}

export const salesRepController = new SalesRepController();
export default salesRepController;

