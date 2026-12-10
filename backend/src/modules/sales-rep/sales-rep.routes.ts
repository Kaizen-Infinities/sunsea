import { Router } from "express";
import { salesRepController } from "./sales-rep.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requirePermission, requireAnyPermission } from "../../middleware/permission.middleware";
import { uploadChequePhoto } from "../../middleware/upload.middleware";

const router = Router();

// Apply authMiddleware to all sales-rep routes
router.use(authMiddleware);

// Next Code
router.get("/next-code", requireAnyPermission("sales-reps.view", "sales-reps.create"), salesRepController.getNextCode);

// Filtered customers for logged in Rep or query repId
router.get("/my-customers", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view"), salesRepController.getMyCustomers);

// Customers by areas / cities
router.get("/customers-by-areas", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view"), salesRepController.getCustomersByAreas);

// Reminders Top-level & by Rep
router.get("/reminders", requirePermission("sales-rep-reminders.view"), salesRepController.getReminders);
router.post("/reminders", requireAnyPermission("sales-rep-reminders.create", "sales-rep-reminders.edit"), salesRepController.createReminder);
router.put("/reminders/:entryId/resolve", requirePermission("sales-rep-reminders.edit"), salesRepController.resolveReminder);

// Cheque Transfers Top-level Routes (must stay above /:id)
router.get("/cheques", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view"), salesRepController.getChequeTransfers);
router.put("/cheques/:entryId/status", requireAnyPermission("sales-reps.edit", "sales-rep-daily-log.edit"), salesRepController.updateChequeStatus);

// Main CRUD (Sales Representatives Master)
router.get("/", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view", "sales-rep-reminders.view"), salesRepController.getAll);
router.post("/", requirePermission("sales-reps.create"), salesRepController.create);
router.get("/:id", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view", "sales-rep-reminders.view"), salesRepController.getById);
router.put("/:id", requirePermission("sales-reps.edit"), salesRepController.update);
router.delete("/:id", requirePermission("sales-reps.delete"), salesRepController.delete);

// Customer Allocation Sub-Routes
router.get("/:id/allocated-customers", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view"), salesRepController.getAllocatedCustomers);
router.get("/:id/available-customers", requireAnyPermission("sales-reps.view", "sales-reps.edit"), salesRepController.getAvailableCustomers);
router.post("/:id/allocate-customers", requirePermission("sales-reps.edit"), salesRepController.allocateCustomers);
router.post("/:id/remove-customers", requirePermission("sales-reps.delete"), salesRepController.removeCustomers);

// Daily Route & Collection Sheet Sub-Routes
router.get("/:id/collection-entries", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view"), salesRepController.getCollectionEntries);
router.get("/:id/daily-entries", requirePermission("sales-rep-daily-log.view"), salesRepController.getDailyEntries);
router.post("/:id/daily-entries/upload-cheque", requireAnyPermission("sales-rep-daily-log.create", "sales-rep-daily-log.edit"), uploadChequePhoto.single("chequePhoto"), salesRepController.uploadChequePhoto);
router.post("/:id/daily-entries", requireAnyPermission("sales-rep-daily-log.create", "sales-rep-daily-log.edit"), salesRepController.saveDailyEntries);
router.delete("/:id/daily-entries/:entryId", requirePermission("sales-rep-daily-log.delete"), salesRepController.deleteDailyEntry);
router.get("/:id/reminders", requirePermission("sales-rep-reminders.view"), salesRepController.getReminders);
router.put("/:id/reminders/:entryId/resolve", requirePermission("sales-rep-reminders.edit"), salesRepController.resolveReminder);

// Cash Handover / Settlement Sub-Routes
router.get("/:id/in-hand-balance", requireAnyPermission("sales-reps.view", "sales-rep-daily-log.view"), salesRepController.getInHandBalance);
router.post("/:id/handovers", requireAnyPermission("sales-reps.edit", "sales-rep-daily-log.edit"), salesRepController.recordHandover);

export default router;
