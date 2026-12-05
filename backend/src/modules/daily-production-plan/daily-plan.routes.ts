import { Router } from "express";
import dailyPlanController from "./daily-plan.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validateMiddleware } from "../../middleware/validate.middleware";
import {
  createDailyPlanSchema,
  updateDailyPlanSchema,
  dailyPlanIdSchema,
  bulkCreateDailyPlanSchema,
  bulkDeleteDailyPlanSchema,
  issueRawMaterialsSchema,
} from "./daily-plan.validation";

const router = Router();

router.post(
  "/bulk-create",
  authMiddleware,
  requirePermission("daily-machine-planning.create"),
  validateMiddleware(bulkCreateDailyPlanSchema),
  dailyPlanController.bulkCreate
);

router.post(
  "/bulk-delete",
  authMiddleware,
  requirePermission("daily-machine-planning.delete"),
  validateMiddleware(bulkDeleteDailyPlanSchema),
  dailyPlanController.bulkDelete
);


router.get(
  "/check-week",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  dailyPlanController.checkWeek
);

router.get(
  "/week-products",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  dailyPlanController.getWeekProducts
);

router.get(
  "/rm-issued-dates",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  dailyPlanController.getRmIssuedDates
);

router.get(
  "/rm-requirements",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  dailyPlanController.getRmRequirements
);

router.get(
  "/rm-used",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  dailyPlanController.getRawMaterialUsed
);

router.post(
  "/issue-raw-materials",
  authMiddleware,
  requirePermission("daily-machine-planning.create"),
  validateMiddleware(issueRawMaterialsSchema),
  dailyPlanController.issueRawMaterials
);

router.post(
  "/",
  authMiddleware,
  requirePermission("daily-machine-planning.create"),
  validateMiddleware(createDailyPlanSchema),
  dailyPlanController.create
);

router.get(
  "/",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  dailyPlanController.findAll
);

router.get(
  "/:dailyPlanId",
  authMiddleware,
  requirePermission("daily-machine-planning.view"),
  validateMiddleware(dailyPlanIdSchema),
  dailyPlanController.findById
);

router.put(
  "/:dailyPlanId",
  authMiddleware,
  requirePermission("daily-machine-planning.edit"),
  validateMiddleware(updateDailyPlanSchema),
  dailyPlanController.update
);

router.delete(
  "/:dailyPlanId",
  authMiddleware,
  requirePermission("daily-machine-planning.delete"),
  validateMiddleware(dailyPlanIdSchema),
  dailyPlanController.delete
);

export default router;
