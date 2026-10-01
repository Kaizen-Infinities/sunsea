import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Logo from "../../../assets/images/sun-sea.webp";
import { 
    FaLock, 
    FaEnvelope, 
    FaKey, 
    FaArrowLeft, 
    FaEye, 
    FaEyeSlash, 
    FaCheckCircle, 
    FaClock, 
    FaRedo,
    FaShieldAlt
} from "react-icons/fa";
import { toast } from "react-toastify";
import { useAppDispatch, useAppSelector } from "../../../hooks/reduxHooks";
import { fetchCompany } from "../../../features/company/companySlice";
import TextInput from "../../../components/form/TextInput/TextInput";
import Button from "../../../components/ui/Button/Button";
import authService from "../../../services/authService";

type Step = "EMAIL" | "OTP" | "PASSWORD" | "SUCCESS";

const ResetPassword = () => {
    const dispatch = useAppDispatch();
    const navigate = useNavigate();

    const { data: company } = useAppSelector((state) => state.company);

    useEffect(() => {
        if (!company) {
            dispatch(fetchCompany());
        }
    }, [dispatch, company]);

    // Step state
    const [step, setStep] = useState<Step>("EMAIL");

    // Form inputs
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState(["", "", "", "", "", ""]);
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    // Visibility toggles
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    // Validation & server errors
    const [validationError, setValidationError] = useState("");
    const [serverError, setServerError] = useState("");
    const [loading, setLoading] = useState(false);

    // Timer states (5 minutes = 300 seconds)
    const [timeLeft, setTimeLeft] = useState(300);
    const [canResend, setCanResend] = useState(false);
    const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

    // Countdown Timer logic for OTP
    useEffect(() => {
        let timer: any;
        if (step === "OTP" && timeLeft > 0) {
            timer = setInterval(() => {
                setTimeLeft((prev) => {
                    if (prev <= 1) {
                        setCanResend(true);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [step, timeLeft]);

    // Format MM:SS
    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    };

    // ─────────────────────────────────────────────────────────────
    // STEP 1: SEND OTP TO EMAIL
    // ─────────────────────────────────────────────────────────────
    const handleSendOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setValidationError("");
        setServerError("");

        const cleanEmail = email.trim();
        if (!cleanEmail) {
            setValidationError("Email Address is required");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(cleanEmail)) {
            setValidationError("Please enter a valid email address");
            return;
        }

        setLoading(true);
        try {
            const res = await authService.sendPasswordResetOtp(cleanEmail);
            toast.success(res?.message || "Verification code sent to your email!");
            setStep("OTP");
            setTimeLeft(300); // 5 minutes
            setCanResend(false);
            setOtp(["", "", "", "", "", ""]);
            setTimeout(() => {
                otpInputRefs.current[0]?.focus();
            }, 250);
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Failed to send verification code. Please check your email.";
            setServerError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    // ─────────────────────────────────────────────────────────────
    // STEP 2: VERIFY OTP
    // ─────────────────────────────────────────────────────────────
    const handleOtpChange = (index: number, value: string) => {
        if (!/^\d*$/.test(value)) return;

        const newOtp = [...otp];
        newOtp[index] = value.slice(-1);
        setOtp(newOtp);
        setValidationError("");
        setServerError("");

        // Auto focus next box
        if (value && index < 5) {
            otpInputRefs.current[index + 1]?.focus();
        }
    };

    const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Backspace" && !otp[index] && index > 0) {
            otpInputRefs.current[index - 1]?.focus();
        }
    };

    const handleOtpPaste = (e: React.ClipboardEvent) => {
        e.preventDefault();
        const pastedData = e.clipboardData.getData("text").trim();
        if (/^\d{6}$/.test(pastedData)) {
            const digits = pastedData.split("");
            setOtp(digits);
            otpInputRefs.current[5]?.focus();
        }
    };

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setValidationError("");
        setServerError("");

        const otpString = otp.join("");
        if (otpString.length < 6) {
            setValidationError("Please enter the complete 6-digit OTP code");
            return;
        }

        if (timeLeft <= 0) {
            setServerError("This OTP has expired. Please click 'Resend Code' below.");
            return;
        }

        setLoading(true);
        try {
            await authService.verifyPasswordResetOtp(email.trim(), otpString);
            toast.success("OTP verified successfully!");
            setStep("PASSWORD");
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Invalid or expired verification code.";
            setServerError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (loading) return;
        setValidationError("");
        setServerError("");
        setLoading(true);
        try {
            const res = await authService.sendPasswordResetOtp(email.trim());
            toast.success(res?.message || "New OTP sent to your email!");
            setTimeLeft(300); // 5 minutes
            setCanResend(false);
            setOtp(["", "", "", "", "", ""]);
            setTimeout(() => {
                otpInputRefs.current[0]?.focus();
            }, 250);
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Failed to resend verification code.";
            setServerError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    // ─────────────────────────────────────────────────────────────
    // STEP 3: SET NEW PASSWORD
    // ─────────────────────────────────────────────────────────────
    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setValidationError("");
        setServerError("");

        if (!newPassword) {
            setValidationError("New password is required");
            return;
        }

        if (newPassword.length < 8) {
            setValidationError("Password must be at least 8 characters");
            return;
        }

        if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
            setValidationError("Password must include at least 1 uppercase, 1 lowercase & 1 digit");
            return;
        }

        if (newPassword !== confirmPassword) {
            setValidationError("Passwords do not match");
            return;
        }

        setLoading(true);
        try {
            const otpString = otp.join("");
            const res = await authService.resetPasswordWithOtp({
                email: email.trim(),
                otp: otpString,
                newPassword
            });
            toast.success(res?.message || "Password reset successfully!");
            setStep("SUCCESS");

            // Auto redirect to login after 2.5 seconds
            setTimeout(() => {
                navigate("/login");
            }, 2500);
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Failed to reset password. Please try again.";
            setServerError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">

            {/* ── LEFT BRANDING PANEL (Matching LoginPage) ── */}
            <div
                className="hidden lg:flex lg:w-1/2 xl:w-[55%] min-h-screen flex-col justify-center relative overflow-hidden"
                style={{
                    background: "linear-gradient(135deg, #1a3a8f 0%, #1e4db7 45%, #1565c0 100%)",
                }}
            >
                {/* Decorative circles */}
                <div
                    className="absolute pointer-events-none"
                    style={{
                        top: "-180px",
                        left: "-180px",
                        width: "480px",
                        height: "480px",
                        borderRadius: "50%",
                        background: "rgba(255,255,255,0.06)",
                        border: "60px solid rgba(255,255,255,0.05)",
                    }}
                />

                <div
                    className="absolute pointer-events-none"
                    style={{
                        bottom: "-160px",
                        right: "-120px",
                        width: "400px",
                        height: "400px",
                        borderRadius: "50%",
                        background: "rgba(255,255,255,0.05)",
                        border: "50px solid rgba(255,255,255,0.04)",
                    }}
                />

                {/* Diagonal stripes */}
                <div
                    className="absolute pointer-events-none inset-0"
                    style={{
                        background:
                            "repeating-linear-gradient(120deg, transparent, transparent 120px, rgba(255,255,255,0.018) 120px, rgba(255,255,255,0.018) 240px)",
                    }}
                />

                {/* Content */}
                <div className="relative z-10 flex flex-col h-full px-12 xl:px-16">
                    <div className="flex-1 flex flex-col justify-center">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-blue-100 text-xs font-semibold w-fit mb-6 backdrop-blur-sm">
                            <FaShieldAlt className="text-emerald-400" />
                            <span>Account Security & Recovery</span>
                        </div>

                        <h1 className="text-4xl xl:text-5xl font-black text-white leading-[1.15] mb-5 tracking-tight">
                            Secure Password<br />
                            Reset Portal
                        </h1>

                        <p className="text-blue-100 text-base leading-relaxed max-w-[540px] opacity-85">
                            Protecting your Sun Sea ERP access with multi-step verification. Reset your credentials safely in just a few simple steps.
                        </p>
                    </div>

                    {/* Copyright */}
                    <p className="text-blue-200 text-xs opacity-50 pb-10">
                        © {new Date().getFullYear()} {company?.companyName || "SunSea"} ERP. All rights reserved.
                    </p>
                </div>
            </div>

            {/* ── RIGHT PANEL: INTERACTIVE RESET FORM ── */}
            <div className="flex-1 flex flex-col justify-center items-center min-h-screen bg-white px-6 sm:px-10 lg:px-12 xl:px-16 py-10">

                {/* Mobile logo */}
                <div className="lg:hidden mb-6 flex flex-col items-center">
                    <img
                        src={company?.logoUrl || Logo}
                        alt="SunSea"
                        className="h-12 object-contain"
                    />
                </div>

                <div className="w-full max-w-[420px]">

                    {/* Step Progression Tabs */}
                    {step !== "SUCCESS" && (
                        <div className="mb-8 bg-slate-50 p-1.5 rounded-2xl border border-slate-200/80 flex items-center justify-between text-xs font-bold">
                            <div className={`flex-1 py-2 px-2.5 rounded-xl text-center flex items-center justify-center gap-1.5 transition-all ${step === "EMAIL" ? "bg-white text-blue-700 shadow-sm border border-slate-200/60" : "text-slate-500"}`}>
                                <span className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[10px] ${step === "EMAIL" ? "bg-blue-600 text-white" : "bg-emerald-600 text-white"}`}>
                                    {step === "EMAIL" ? "1" : "✓"}
                                </span>
                                <span>Email</span>
                            </div>

                            <div className={`flex-1 py-2 px-2.5 rounded-xl text-center flex items-center justify-center gap-1.5 transition-all ${step === "OTP" ? "bg-white text-blue-700 shadow-sm border border-slate-200/60" : "text-slate-500"}`}>
                                <span className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[10px] ${step === "OTP" ? "bg-blue-600 text-white" : step === "PASSWORD" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"}`}>
                                    {step === "PASSWORD" ? "✓" : "2"}
                                </span>
                                <span>OTP</span>
                            </div>

                            <div className={`flex-1 py-2 px-2.5 rounded-xl text-center flex items-center justify-center gap-1.5 transition-all ${step === "PASSWORD" ? "bg-white text-blue-700 shadow-sm border border-slate-200/60" : "text-slate-500"}`}>
                                <span className={`w-4.5 h-4.5 rounded-full flex items-center justify-center text-[10px] ${step === "PASSWORD" ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}>
                                    3
                                </span>
                                <span>Password</span>
                            </div>
                        </div>
                    )}

                    {/* General Server Error Message */}
                    {serverError && (
                        <div className="mb-6 px-4 py-3 bg-red-50 text-red-600 text-sm rounded-xl border border-red-100 font-medium">
                            {serverError}
                        </div>
                    )}

                    {/* ───────────────────────────────────────────────────────────── */}
                    {/* STEP 1: EMAIL ADDRESS */}
                    {/* ───────────────────────────────────────────────────────────── */}
                    {step === "EMAIL" && (
                        <div>
                            <div className="mb-6">
                                <h2 className="text-[1.85rem] font-black leading-tight mb-2 bg-gradient-to-r from-blue-700 to-cyan-500 bg-clip-text text-transparent">
                                    Forgot Password?
                                </h2>
                                <p className="text-slate-400 text-sm leading-relaxed">
                                    Enter your registered email address to receive a secure 6-digit verification code.
                                </p>
                            </div>

                            <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
                                <TextInput
                                    label="Registered Email Address"
                                    name="email"
                                    type="email"
                                    value={email}
                                    placeholder="you@sunsea.com"
                                    required
                                    icon={<FaEnvelope />}
                                    disabled={loading}
                                    autoComplete="email"
                                    error={validationError}
                                    inputClassName="login-input !bg-white !text-slate-900 !border-slate-300 focus:!border-blue-600 focus:!ring-blue-600/20 placeholder:!text-slate-400 font-semibold"
                                    labelClassName="!text-slate-700 font-extrabold"
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        setValidationError("");
                                        setServerError("");
                                    }}
                                />

                                <div className="pt-2">
                                    <Button
                                        text={loading ? "Verifying & Sending OTP..." : "Send Verification Code →"}
                                        type="submit"
                                        size="lg"
                                        variant="primary"
                                        width="100%"
                                        disabled={loading}
                                        className="!bg-gradient-to-r !from-blue-700 !to-blue-500 hover:!from-blue-800 hover:!to-blue-600 !shadow-md !shadow-blue-500/20"
                                    />
                                </div>
                            </form>
                        </div>
                    )}

                    {/* ───────────────────────────────────────────────────────────── */}
                    {/* STEP 2: 6-DIGIT OTP ENTRY */}
                    {/* ───────────────────────────────────────────────────────────── */}
                    {step === "OTP" && (
                        <div>
                            <div className="mb-6">
                                <h2 className="text-[1.85rem] font-black leading-tight mb-2 bg-gradient-to-r from-blue-700 to-cyan-500 bg-clip-text text-transparent">
                                    Enter 6-Digit OTP
                                </h2>
                                <p className="text-slate-400 text-sm leading-relaxed">
                                    We sent a 6-digit code to <strong className="text-slate-700 font-bold">{email}</strong>
                                </p>
                            </div>

                            <form onSubmit={handleVerifyOtp} className="space-y-5" noValidate>
                                <div>
                                    <div className="flex justify-between items-center mb-2">
                                        <label className="text-sm font-extrabold text-slate-700">
                                            Security Code *
                                        </label>
                                        <div className={`text-xs font-bold flex items-center gap-1.5 ${timeLeft > 60 ? "text-slate-600" : "text-red-600 animate-pulse"}`}>
                                            <FaClock className="text-xs" />
                                            <span>Expires in {formatTime(timeLeft)}</span>
                                        </div>
                                    </div>

                                    {/* 6 Digit Inputs */}
                                    <div className="flex justify-between gap-2 sm:gap-2.5" onPaste={handleOtpPaste}>
                                        {otp.map((digit, idx) => (
                                            <input
                                                key={idx}
                                                ref={(el) => { otpInputRefs.current[idx] = el; }}
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={1}
                                                value={digit}
                                                onChange={(e) => handleOtpChange(idx, e.target.value)}
                                                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                                                disabled={loading}
                                                className="w-12 h-14 sm:w-13 sm:h-15 text-center text-2xl font-mono font-bold rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none transition-all shadow-xs"
                                            />
                                        ))}
                                    </div>
                                    {validationError && (
                                        <p className="text-xs text-red-500 font-semibold mt-1.5">
                                            {validationError}
                                        </p>
                                    )}
                                </div>

                                <div className="pt-2">
                                    <Button
                                        text={loading ? "Verifying Code..." : "Verify OTP Code →"}
                                        type="submit"
                                        size="lg"
                                        variant="primary"
                                        width="100%"
                                        disabled={loading || otp.join("").length < 6}
                                        className="!bg-gradient-to-r !from-blue-700 !to-blue-500 hover:!from-blue-800 hover:!to-blue-600 !shadow-md !shadow-blue-500/20"
                                    />
                                </div>

                                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-semibold">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStep("EMAIL");
                                            setValidationError("");
                                            setServerError("");
                                        }}
                                        className="text-slate-500 hover:text-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <FaArrowLeft className="text-[10px]" />
                                        <span>Change Email</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleResendOtp}
                                        disabled={loading || !canResend}
                                        className={`flex items-center gap-1.5 transition-colors ${canResend ? "text-blue-600 hover:text-blue-700 font-bold cursor-pointer" : "text-slate-400 cursor-not-allowed"}`}
                                    >
                                        <FaRedo className={`text-[10px] ${loading ? "animate-spin" : ""}`} />
                                        <span>Resend Code {timeLeft > 0 ? `(${timeLeft}s)` : ""}</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* ───────────────────────────────────────────────────────────── */}
                    {/* STEP 3: SET NEW PASSWORD */}
                    {/* ───────────────────────────────────────────────────────────── */}
                    {step === "PASSWORD" && (
                        <div>
                            <div className="mb-6">
                                <h2 className="text-[1.85rem] font-black leading-tight mb-2 bg-gradient-to-r from-blue-700 to-cyan-500 bg-clip-text text-transparent">
                                    Set New Password
                                </h2>
                                <p className="text-slate-400 text-sm leading-relaxed">
                                    Create a secure new password for your account.
                                </p>
                            </div>

                            <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
                                <TextInput
                                    label="New Password"
                                    name="newPassword"
                                    type={showPassword ? "text" : "password"}
                                    value={newPassword}
                                    placeholder="Minimum 8 characters"
                                    required
                                    icon={<FaLock />}
                                    disabled={loading}
                                    autoComplete="new-password"
                                    inputClassName="login-input !bg-white !text-slate-900 !border-slate-300 focus:!border-blue-600 focus:!ring-blue-600/20 placeholder:!text-slate-400 font-semibold"
                                    labelClassName="!text-slate-700 font-extrabold"
                                    onChange={(e) => {
                                        setNewPassword(e.target.value);
                                        setValidationError("");
                                        setServerError("");
                                    }}
                                    trailingIcon={
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            disabled={loading}
                                            tabIndex={-1}
                                            className="text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                                        >
                                            {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                                        </button>
                                    }
                                />

                                <TextInput
                                    label="Confirm New Password"
                                    name="confirmPassword"
                                    type={showConfirmPassword ? "text" : "password"}
                                    value={confirmPassword}
                                    placeholder="Re-enter new password"
                                    required
                                    icon={<FaLock />}
                                    disabled={loading}
                                    autoComplete="new-password"
                                    error={validationError}
                                    inputClassName="login-input !bg-white !text-slate-900 !border-slate-300 focus:!border-blue-600 focus:!ring-blue-600/20 placeholder:!text-slate-400 font-semibold"
                                    labelClassName="!text-slate-700 font-extrabold"
                                    onChange={(e) => {
                                        setConfirmPassword(e.target.value);
                                        setValidationError("");
                                        setServerError("");
                                    }}
                                    trailingIcon={
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                                            disabled={loading}
                                            tabIndex={-1}
                                            className="text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                                        >
                                            {showConfirmPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                                        </button>
                                    }
                                />

                                <div className="pt-2">
                                    <Button
                                        text={loading ? "Updating Password..." : "Reset Password & Login"}
                                        type="submit"
                                        size="lg"
                                        variant="primary"
                                        width="100%"
                                        disabled={loading}
                                        className="!bg-gradient-to-r !from-blue-700 !to-blue-500 hover:!from-blue-800 hover:!to-blue-600 !shadow-md !shadow-blue-500/20"
                                    />
                                </div>
                            </form>
                        </div>
                    )}

                    {/* ───────────────────────────────────────────────────────────── */}
                    {/* STEP 4: SUCCESS */}
                    {/* ───────────────────────────────────────────────────────────── */}
                    {step === "SUCCESS" && (
                        <div className="text-center py-6">
                            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-200 shadow-sm animate-bounce">
                                <FaCheckCircle className="text-3xl" />
                            </div>
                            <h2 className="text-2xl font-black text-slate-900 mb-2 tracking-tight">
                                Password Reset Complete!
                            </h2>
                            <p className="text-slate-500 text-sm mb-6 leading-relaxed">
                                Your account password has been updated successfully. Redirecting to login screen...
                            </p>

                            <Button
                                text="Go to Login Now →"
                                type="button"
                                size="lg"
                                variant="primary"
                                width="100%"
                                onClick={() => navigate("/login")}
                                className="!bg-gradient-to-r !from-blue-700 !to-blue-500 hover:!from-blue-800 hover:!to-blue-600"
                            />
                        </div>
                    )}

                    {/* Return to Login link */}
                    {step !== "SUCCESS" && (
                        <div className="text-center mt-8 pt-4 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => navigate("/login")}
                                className="text-sm font-semibold text-slate-500 hover:text-blue-600 transition-colors focus:outline-none inline-flex items-center gap-2 cursor-pointer"
                            >
                                <FaArrowLeft className="text-xs" />
                                <span>Back to Login</span>
                            </button>
                        </div>
                    )}

                </div>
            </div>
        </div>
    );
};

export default ResetPassword;