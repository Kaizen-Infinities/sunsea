import { Router } from "express";
import stockLedgerController from "./stock-ledger.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";

const router = Router();

router.get("/", authMiddleware, requirePermission("stock-ledger.view"), stockLedgerController.getLedger);

export default router;
