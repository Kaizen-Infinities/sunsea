import { Request, Response } from "express";
import stockJournalService from "./stock-journal.service";
import { createStockJournalSchema, updateStockJournalSchema } from "./stock-journal.validation";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { ApiResponse } from "../../utils/ApiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { getIO } from "../../socket/socket";

async function getCompanyId(req: Request): Promise<string> {
  const user = req.user as any;
  if (user?.companyId) return user.companyId;
  const first = await prisma.company.findFirst({ select: { id: true } });
  if (!first) throw new ApiError(400, "Company context not found");
  return first.id;
}

function getAuditCtx(req: Request) {
  const user = req.user as any;
  return {
    userId: user?.userId,
    adminId: user?.adminId ? BigInt(user.adminId) : undefined,
  };
}

class StockJournalController {
  getNextNumber = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const nextNo = await stockJournalService.getNextNumber(companyId);
    return res.status(200).json(new ApiResponse("Next stock journal number fetched", { nextNumber: nextNo }));
  });

  getAll = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const result = await stockJournalService.getAll(companyId, {
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      journalType: typeof req.query.journalType === "string" ? req.query.journalType : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
    });
    return res.status(200).json(new ApiResponse("Stock journals fetched", result));
  });

  getById = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const result = await stockJournalService.getById(String(req.params.id), companyId);
    return res.status(200).json(new ApiResponse("Stock journal details fetched", result));
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const validated = createStockJournalSchema.parse(req.body);
    const result = await stockJournalService.create(companyId, validated, getAuditCtx(req));
    try {
      getIO().emit("stockJournal:created", result);
    } catch {}
    return res.status(201).json(new ApiResponse("Stock journal created successfully", result));
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const validated = updateStockJournalSchema.parse(req.body);
    const result = await stockJournalService.update(String(req.params.id), companyId, validated, getAuditCtx(req));
    try {
      getIO().emit("stockJournal:updated", result);
    } catch {}
    return res.status(200).json(new ApiResponse("Stock journal updated successfully", result));
  });

  post = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const result = await stockJournalService.post(String(req.params.id), companyId, getAuditCtx(req));
    try {
      getIO().emit("stockJournal:updated", result);
    } catch {}
    return res.status(200).json(new ApiResponse("Stock journal posted successfully", result));
  });

  cancel = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const result = await stockJournalService.cancel(String(req.params.id), companyId, getAuditCtx(req));
    try {
      getIO().emit("stockJournal:updated", result);
    } catch {}
    return res.status(200).json(new ApiResponse("Stock journal cancelled successfully", result));
  });

  delete = asyncHandler(async (req: Request, res: Response) => {
    const companyId = await getCompanyId(req);
    const result = await stockJournalService.delete(String(req.params.id), companyId);
    try {
      getIO().emit("stockJournal:deleted", result);
    } catch {}
    return res.status(200).json(new ApiResponse("Stock journal deleted successfully", result));
  });
}

export default new StockJournalController();
