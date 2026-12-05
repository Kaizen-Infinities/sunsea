import { Request, Response } from "express";
import stockLedgerService from "./stock-ledger.service";
import { ApiResponse } from "../../utils/ApiResponse";
import { asyncHandler } from "../../utils/asyncHandler";

class StockLedgerController {
  getLedger = asyncHandler(async (req: Request, res: Response) => {
    const itemType =
      req.query.itemType === "FINISHED_GOOD"
        ? "FINISHED_GOOD"
        : req.query.itemType === "RAW_MATERIAL"
          ? "RAW_MATERIAL"
          : "ALL";
    const itemId = typeof req.query.itemId === "string" ? req.query.itemId : "all";
    const storeId = typeof req.query.storeId === "string" ? req.query.storeId : undefined;
    const startDate = typeof req.query.startDate === "string" ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === "string" ? req.query.endDate : undefined;

    const result = await stockLedgerService.getLedger({
      itemType,
      itemId,
      storeId,
      startDate,
      endDate,
    });
    return res.status(200).json(new ApiResponse("Stock ledger fetched successfully", result));
  });
}

export default new StockLedgerController();
