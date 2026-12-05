import { Router } from "express";
import { telecallerController } from "./telecaller.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requirePermission, requireAnyPermission } from "../../middleware/permission.middleware";

const router = Router();

router.use(authMiddleware);

// Auto-generate next Telecaller code
router.get("/next-code", requireAnyPermission("telecallers.view", "telecallers.create"), telecallerController.getNextCode);

// Dashboard & Reports
router.get("/dashboard", requireAnyPermission("telecaller-dashboard.view", "telecaller-calls.view"), telecallerController.getDashboard);
router.get("/reports", requireAnyPermission("telecaller-reports.view", "telecaller-calls.view"), telecallerController.getReports);

// Scoped assigned customers for logged-in telecaller (or selected telecaller for Super Admin)
router.get("/my-customers", requireAnyPermission("telecaller-calls.view", "telecallers.view"), telecallerController.getMyCustomers);

// Call Logs & Customer Call History
router.get("/calls", requireAnyPermission("telecaller-calls.view", "telecaller-reports.view"), telecallerController.getCalls);
router.post("/calls/bulk", requirePermission("telecaller-calls.create"), telecallerController.createBulkCalls);
router.post("/calls", requirePermission("telecaller-calls.create"), telecallerController.createCall);
router.put("/calls/:callId", requirePermission("telecaller-calls.edit"), telecallerController.updateCall);
router.get("/customers/:customerId/history", requirePermission("telecaller-calls.view"), telecallerController.getCustomerHistory);

// Follow-up Reminders
router.get("/follow-ups", requirePermission("telecaller-followups.view"), telecallerController.getFollowUps);
router.post("/follow-ups", requirePermission("telecaller-followups.create"), telecallerController.createFollowUp);
router.put("/follow-ups/:followUpId/complete", requirePermission("telecaller-followups.edit"), telecallerController.completeFollowUp);

// Telecaller Master CRUD (Super Admin)
router.get("/", requireAnyPermission("telecallers.view", "telecaller-dashboard.view", "telecaller-reports.view"), telecallerController.getAll);
router.post("/", requirePermission("telecallers.create"), telecallerController.create);
router.get("/:id", requirePermission("telecallers.view"), telecallerController.getById);
router.put("/:id", requirePermission("telecallers.edit"), telecallerController.update);
router.delete("/:id", requirePermission("telecallers.delete"), telecallerController.delete);

// Customer Allocation Sub-Routes
router.get("/:id/allocated-customers", requirePermission("telecallers.view"), telecallerController.getAllocatedCustomers);
router.get("/:id/available-customers", requireAnyPermission("telecallers.view", "telecallers.edit"), telecallerController.getAvailableCustomers);
router.post("/:id/allocate-customers", requirePermission("telecallers.edit"), telecallerController.allocateCustomers);
router.post("/:id/remove-customers", requirePermission("telecallers.delete"), telecallerController.removeCustomers);

export default router;
