import { Router } from "express";
import stockJournalController from "./stock-journal.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";

const router = Router();

router.get("/next-number", authMiddleware, requirePermission("stock-journal.view"), stockJournalController.getNextNumber);
router.get("/", authMiddleware, requirePermission("stock-journal.view"), stockJournalController.getAll);
router.get("/:id", authMiddleware, requirePermission("stock-journal.view"), stockJournalController.getById);
router.post("/", authMiddleware, requirePermission("stock-journal.create"), stockJournalController.create);
router.put("/:id", authMiddleware, requirePermission("stock-journal.edit"), stockJournalController.update);
router.post("/:id/post", authMiddleware, requirePermission("stock-journal.edit"), stockJournalController.post);
router.post("/:id/cancel", authMiddleware, requirePermission("stock-journal.edit"), stockJournalController.cancel);
router.delete("/:id", authMiddleware, requirePermission("stock-journal.delete"), stockJournalController.delete);

export default router;
