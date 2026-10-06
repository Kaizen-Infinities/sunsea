import { Router } from "express";
import { salesRepController } from "./sales-rep.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";

const router = Router();

// Apply authMiddleware to all sales-rep routes
router.use(authMiddleware);

// Next Code
router.get("/next-code", requirePermission("sales-reps.view"), salesRepController.getNextCode);

// Filtered customers for logged in Rep or query repId
router.get("/my-customers", requirePermission("sales-reps.view"), salesRepController.getMyCustomers);

// Customers by areas / cities
router.get("/customers-by-areas", requirePermission("sales-reps.view"), salesRepController.getCustomersByAreas);

// Reminders Top-level & by Rep
router.get("/reminders", requirePermission("sales-reps.view"), salesRepController.getReminders);
router.post("/reminders", requirePermission("sales-reps.view"), salesRepController.createReminder);
router.put("/reminders/:entryId/resolve", requirePermission("sales-reps.edit"), salesRepController.resolveReminder);

// Main CRUD
router.get("/", requirePermission("sales-reps.view"), salesRepController.getAll);
router.post("/", requirePermission("sales-reps.create"), salesRepController.create);
router.get("/:id", requirePermission("sales-reps.view"), salesRepController.getById);
router.put("/:id", requirePermission("sales-reps.edit"), salesRepController.update);
router.delete("/:id", requirePermission("sales-reps.delete"), salesRepController.delete);

// Customer Allocation Sub-Routes
router.get("/:id/allocated-customers", requirePermission("sales-reps.view"), salesRepController.getAllocatedCustomers);
router.get("/:id/available-customers", requirePermission("sales-reps.view"), salesRepController.getAvailableCustomers);
router.post("/:id/allocate-customers", requirePermission("sales-reps.edit"), salesRepController.allocateCustomers);
router.post("/:id/remove-customers", requirePermission("sales-reps.delete"), salesRepController.removeCustomers);

// Daily Route & Collection Sheet Sub-Routes
router.get("/:id/daily-entries", requirePermission("sales-reps.view"), salesRepController.getDailyEntries);
router.post("/:id/daily-entries", requirePermission("sales-reps.edit"), salesRepController.saveDailyEntries);
router.delete("/:id/daily-entries/:entryId", requirePermission("sales-reps.delete"), salesRepController.deleteDailyEntry);
router.get("/:id/reminders", requirePermission("sales-reps.view"), salesRepController.getReminders);
router.put("/:id/reminders/:entryId/resolve", requirePermission("sales-reps.edit"), salesRepController.resolveReminder);

// Cash Handover / Settlement Sub-Routes
router.get("/:id/in-hand-balance", requirePermission("sales-reps.view"), salesRepController.getInHandBalance);
router.post("/:id/handovers", requirePermission("sales-reps.edit"), salesRepController.recordHandover);

export default router;
