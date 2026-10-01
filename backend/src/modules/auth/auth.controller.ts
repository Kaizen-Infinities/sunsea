import { Request, Response, NextFunction } from "express";

import { asyncHandler } from "../../utils/asyncHandler";
import { ApiResponse } from "../../utils/ApiResponse";
import { authService } from "./auth.service";
import { isProduction } from "../../config/env";

import {
  LoginDto,
  RegisterDto,
  ChangePasswordDto,
  PasswordResetRequestDto,
  PasswordResetDto
} from "../../types/auth.types";

// ============================================================
// AUTHENTICATION
// ============================================================

export const register = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as RegisterDto;

  const user = await authService.register(
    payload,
    req.ip,
    req.get("user-agent") ?? undefined
  );

  res.status(201).json(
    new ApiResponse("User registered successfully", user)
  );
  return;
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as LoginDto;

  const authResult = await authService.login(
    payload,
    req.ip,
    req.get("user-agent") ?? undefined
  );

  res.status(200).json(
    new ApiResponse("Login successful", {
      accessToken: authResult.tokens.accessToken,
      accessTokenExpiresAt: authResult.tokens.accessTokenExpiresAt,
      user: authResult.user,
      session: authResult.sessionInfo
    })
  );
  return;
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId as string;
  const sessionId = req.user?.sessionId as string;

  await authService.logout(
    userId,
    sessionId,
    req.ip,
    req.get("user-agent") ?? undefined
  );

  res.status(200).json(new ApiResponse("Logout successful"));
  return;
});

export const logoutAllSessions = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId as string;

    await authService.logoutAllSessions(
      userId,
      req.ip,
      req.get("user-agent") ?? undefined
    );

    res.status(200).json(new ApiResponse("All sessions logged out successfully"));
    return;
  }
);

// ============================================================
// SESSION MANAGEMENT
// ============================================================

export const getActiveSessions = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId as string;

    const sessions = await authService.getActiveSessions(userId);

    res.status(200).json(
      new ApiResponse("Active sessions retrieved successfully", sessions)
    );
    return;
  }
);

// ============================================================
// PASSWORD MANAGEMENT
// ============================================================

export const changePassword = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId as string;
    const payload = req.body as ChangePasswordDto;

    await authService.changePassword(
      userId,
      payload.oldPassword,
      payload.newPassword,
      req.ip,
      req.get("user-agent") ?? undefined
    );

    res.status(200).json(new ApiResponse("Password changed successfully"));
    return;
  }
);

export const forceChangePassword = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId as string;
    const { newPassword } = req.body as { newPassword: string };

    await authService.forceChangePassword(
      userId,
      newPassword,
      req.ip,
      req.get("user-agent") ?? undefined
    );

    res.status(200).json(new ApiResponse("Password updated successfully. Please login with your new password."));
    return;
  }
);

export const requestPasswordReset = asyncHandler(
  async (req: Request, res: Response) => {
    const payload = req.body as { email: string };

    await authService.sendPasswordResetOtp(payload.email, req.ip);

    res.status(200).json(
      new ApiResponse("Verification OTP sent successfully to your email. Valid for 5 minutes.")
    );
    return;
  }
);

export const sendPasswordResetOtp = asyncHandler(
  async (req: Request, res: Response) => {
    const payload = req.body as { email: string };

    await authService.sendPasswordResetOtp(payload.email, req.ip);

    res.status(200).json(
      new ApiResponse("Verification OTP sent successfully to your email. Valid for 5 minutes.")
    );
    return;
  }
);

export const verifyPasswordResetOtp = asyncHandler(
  async (req: Request, res: Response) => {
    const { email, otp } = req.body as { email: string; otp: string };

    const result = await authService.verifyPasswordResetOtp(email, otp);

    res.status(200).json(
      new ApiResponse("OTP verified successfully", result)
    );
    return;
  }
);

export const resetPasswordWithOtp = asyncHandler(
  async (req: Request, res: Response) => {
    const { email, otp, newPassword } = req.body as { email: string; otp: string; newPassword: string };

    await authService.resetPasswordWithOtp(email, otp, newPassword, req.ip);

    res.status(200).json(
      new ApiResponse("Password reset successfully! You can now log in with your new password.")
    );
    return;
  }
);

export const resetPassword = asyncHandler(
  async (req: Request, res: Response) => {
    const payload = req.body as any;

    if (payload.otp && payload.email) {
      await authService.resetPasswordWithOtp(
        payload.email,
        payload.otp,
        payload.newPassword,
        req.ip
      );
    } else if (payload.token) {
      await authService.resetPassword(
        payload.token,
        payload.newPassword,
        req.ip
      );
    } else {
      res.status(400).json(new ApiResponse("Missing token or OTP information for password reset"));
      return;
    }

    res.status(200).json(new ApiResponse("Password reset successfully! You can now log in."));
    return;
  }
);

// ============================================================
// USER PROFILE
// ============================================================

export const getProfile = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?.userId as string;

    const user = await authService.getProfile(userId);

    res.status(200).json(new ApiResponse("Profile fetched successfully", user));
    return;
  }
);

