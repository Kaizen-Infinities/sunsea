import { z } from "zod";

/**
 * Shared password validation rules
 * used across authentication workflows.
 */
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must not exceed 72 characters")
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$/, {
    message:
      "Password must contain at least one uppercase letter, one lowercase letter, and one digit"
  });

/**
 * User registration validation schema.
 */
export const registerSchema = z.object({
  body: z.object({
    fullName: z.string().min(3, "Full name must be at least 3 characters"),
    email: z.string().email("Invalid email format"),
    username: z.string().min(3, "Username must be at least 3 characters").max(50),
    password: passwordSchema,
    roleId: z.union([z.string(), z.coerce.bigint()]).optional(),
    employeeId: z.string().optional()
  })
});

/**
 * User login validation schema.
 */
export const loginSchema = z.object({
  body: z.object({
    email: z.string().min(3, "Username or email must be at least 3 characters"),
    password: z.string().min(1, "Password is required")
  })
});

/**
 * Password reset request validation schema (Sends OTP).
 */
export const passwordResetRequestSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format")
  })
});

/**
 * Password reset verify OTP schema.
 */
export const passwordResetVerifyOtpSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format"),
    otp: z.string().min(4, "OTP code is required")
  })
});

/**
 * Password reset with OTP validation schema.
 */
export const passwordResetWithOtpSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format"),
    otp: z.string().min(4, "OTP code is required"),
    newPassword: z.string().min(6, "Password must be at least 6 characters")
  })
});

/**
 * Legacy token-based password reset schema.
 */
export const passwordResetSchema = z.object({
  body: z.object({
    token: z.string().optional(),
    email: z.string().email().optional(),
    otp: z.string().optional(),
    newPassword: z.string().min(6, "Password must be at least 6 characters")
  })
});

/**
 * Change password validation schema.
 */
export const changePasswordSchema = z.object({
  body: z.object({
    oldPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema
  })
});

/**
 * Force change password validation schema (for first-time login without OTP).
 */
export const forceChangePasswordSchema = z.object({
  body: z.object({
    newPassword: passwordSchema
  })
});