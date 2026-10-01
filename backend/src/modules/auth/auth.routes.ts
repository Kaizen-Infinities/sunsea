import { Router } from "express";

import {
  register,
  login,
  logout,
  logoutAllSessions,
  changePassword,
  forceChangePassword,
  requestPasswordReset,
  sendPasswordResetOtp,
  verifyPasswordResetOtp,
  resetPasswordWithOtp,
  resetPassword,
  getProfile,
  getActiveSessions
} from "./auth.controller";

import { validateMiddleware } from "../../middleware/validate.middleware";

import {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  forceChangePasswordSchema,
  passwordResetRequestSchema,
  passwordResetVerifyOtpSchema,
  passwordResetWithOtpSchema,
  passwordResetSchema
} from "./auth.validation";

import { authMiddleware } from "../../middleware/auth.middleware";
import { roleMiddleware } from "../../middleware/role.middleware";

const router = Router();

// ============================================================
// PUBLIC ROUTES
// ============================================================

router.post("/login", validateMiddleware(loginSchema), login);

router.post("/password-reset-request",
  validateMiddleware(passwordResetRequestSchema), 
  requestPasswordReset
);

router.post("/password-reset/send-otp",
  validateMiddleware(passwordResetRequestSchema), 
  sendPasswordResetOtp
);

router.post("/password-reset/verify-otp",
  validateMiddleware(passwordResetVerifyOtpSchema), 
  verifyPasswordResetOtp
);

router.post("/password-reset/reset-otp",
  validateMiddleware(passwordResetWithOtpSchema), 
  resetPasswordWithOtp
);

router.post("/password-reset",
  validateMiddleware(passwordResetSchema), 
  resetPassword
);

// ============================================================
// PROTECTED ROUTES
// ============================================================

router.post("/register",
  authMiddleware,
  roleMiddleware("ROLE_ADMIN"),
  validateMiddleware(registerSchema),
  register
);

router.post("/logout", authMiddleware, logout);

router.post("/logout-all-sessions", authMiddleware, logoutAllSessions);

router.get("/sessions", authMiddleware, getActiveSessions);

router.post("/change-password",
  authMiddleware, 
  validateMiddleware(changePasswordSchema), 
  changePassword
);

router.post("/force-change-password",
  authMiddleware,
  validateMiddleware(forceChangePasswordSchema),
  forceChangePassword
);

router.get("/me", authMiddleware, getProfile);

export default router;