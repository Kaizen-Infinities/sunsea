import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Logo from "../../../assets/images/sun-sea.webp";
import {
    FaLock,
    FaKey,
    FaEye,
    FaEyeSlash,
    FaCheckCircle,
    FaArrowLeft,
    FaUser,
    FaShieldAlt,
    FaCheck,
    FaTimes,
    FaInfoCircle
} from "react-icons/fa";
import { toast } from "react-toastify";
import { useAppDispatch, useAppSelector } from "../../../hooks/reduxHooks";
import { fetchCompany } from "../../../features/company/companySlice";
import { logoutUser } from "../../../features/auth/authSlice";
import TextInput from "../../../components/form/TextInput/TextInput";
import Button from "../../../components/ui/Button/Button";
import authService from "../../../services/authService";

const ForcePasswordReset: React.FC = () => {
    const dispatch = useAppDispatch();
    const navigate = useNavigate();
    const location = useLocation();

    const { user, accessToken } = useAppSelector((state) => state.auth);
    const { data: company } = useAppSelector((state) => state.company);

    useEffect(() => {
        if (!company) {
            dispatch(fetchCompany());
        }
    }, [dispatch, company]);

    // If user is neither in redux nor redirected with state, navigate to login
    const locationState = location.state as { username?: string; email?: string; userId?: string; fullName?: string } | null;
    const activeUser = user || locationState;

    useEffect(() => {
        if (!activeUser && !accessToken) {
            navigate("/login", { replace: true });
        }
    }, [activeUser, accessToken, navigate]);

    // Form inputs
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    // Visibility toggles
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    // Validation & loading
    const [validationError, setValidationError] = useState("");
    const [serverError, setServerError] = useState("");
    const [loading, setLoading] = useState(false);

    // Password validation rules
    const hasMinLength = newPassword.length >= 8;
    const hasUppercase = /[A-Z]/.test(newPassword);
    const hasLowercase = /[a-z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);
    const isPasswordValid = hasMinLength && hasUppercase && hasLowercase && hasNumber;
    const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

    const handleBackToLogin = async () => {
        await dispatch(logoutUser());
        navigate("/login", { replace: true });
    };

    const handleForceResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setValidationError("");
        setServerError("");

        if (!newPassword) {
            setValidationError("New password is required");
            return;
        }

        if (!isPasswordValid) {
            setValidationError("Password must satisfy all security requirements below");
            return;
        }

        if (!confirmPassword) {
            setValidationError("Please confirm your new password");
            return;
        }

        if (newPassword !== confirmPassword) {
            setValidationError("Passwords do not match");
            return;
        }

        setLoading(true);
        try {
            await authService.forceChangePassword({ newPassword });

            toast.success("Password set successfully! Please log in with your new password.");

            // Clear any temporary auth session
            await dispatch(logoutUser());

            // Redirect back to login page
            navigate("/login", { replace: true });
        } catch (err: any) {
            const msg =
                err?.response?.data?.message ||
                err?.message ||
                "Failed to update password. Please try again.";
            setServerError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
            {/* ── LEFT BRANDING PANEL ── */}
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

                {/* Content */}
                <div className="relative z-10 flex flex-col h-full px-12 xl:px-16">
                    <div className="flex-1 flex flex-col justify-center">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/20 text-blue-200 text-xs font-semibold w-fit mb-6 border border-blue-400/20">
                            <FaShieldAlt className="text-blue-300" />
                            Account Security Setup
                        </div>

                        <h1 className="text-4xl xl:text-5xl font-black text-white leading-[1.1] mb-5 tracking-tight">
                            Set Your New<br />Password
                        </h1>

                        <p className="text-blue-100 text-base leading-relaxed max-w-[500px] opacity-80">
                            For security purposes, this account requires a personalized password update on initial login. Once configured, you will use your new password to access all system features.
                        </p>
                    </div>

                    <p className="text-blue-200 text-xs opacity-50 pb-10">
                        © {new Date().getFullYear()} {company?.companyName || "SunSea"} ERP. All rights reserved.
                    </p>
                </div>
            </div>

            {/* ── RIGHT ACTION PANEL ── */}
            <div className="flex-1 flex flex-col justify-center items-center min-h-screen bg-white px-6 sm:px-10 lg:px-12 xl:px-16 py-10">
                {/* Mobile Logo */}
                <div className="lg:hidden mb-6 flex flex-col items-center">
                    <img
                        src={company?.logoUrl || Logo}
                        alt="SunSea"
                        className="h-12 object-contain"
                    />
                </div>

                <div className="w-full max-w-[420px]">
                    {/* Header */}
                    <div className="mb-6">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center text-xl mb-4 border border-amber-500/20">
                            <FaKey />
                        </div>
                        <h2 className="text-[1.75rem] font-black leading-tight mb-2 text-slate-800">
                            Set New Password
                        </h2>
                        <p className="text-slate-500 text-sm leading-relaxed">
                            Please create a new, secure password to continue.
                        </p>
                    </div>

                    {/* User identifier badge */}
                    {activeUser && (
                        <div className="mb-5 px-3.5 py-2.5 bg-blue-50/70 rounded-xl border border-blue-100 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                <FaUser size={12} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-900 truncate">
                                    {activeUser.fullName || activeUser.username}
                                </div>
                                <div className="text-[11px] text-blue-700 font-mono truncate">
                                    @{activeUser.username} {activeUser.email ? `• ${activeUser.email}` : ""}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Server Error Message */}
                    {serverError && (
                        <div className="mb-4 px-4 py-3 bg-red-50 text-red-600 text-sm rounded-xl border border-red-100 font-medium">
                            {serverError}
                        </div>
                    )}

                    {/* Form */}
                    <form onSubmit={handleForceResetPassword} className="space-y-4" noValidate>
                        {/* New Password */}
                        <TextInput
                            label="New Password"
                            name="newPassword"
                            type={showPassword ? "text" : "password"}
                            value={newPassword}
                            placeholder="Enter new password"
                            required
                            icon={<FaLock />}
                            disabled={loading}
                            autoComplete="new-password"
                            error={validationError && !newPassword ? validationError : ""}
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
                                    title={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                                </button>
                            }
                        />

                        {/* Password Requirements Helper */}
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                            <div className="font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                                <FaInfoCircle className="text-blue-500" size={12} />
                                Password Requirements:
                            </div>
                            <div className="grid grid-cols-2 gap-1 text-[11px]">
                                <div className={`flex items-center gap-1.5 ${hasMinLength ? "text-emerald-600 font-bold" : "text-slate-500"}`}>
                                    {hasMinLength ? <FaCheck size={10} /> : <FaTimes size={10} />}
                                    Min 8 characters
                                </div>
                                <div className={`flex items-center gap-1.5 ${hasUppercase ? "text-emerald-600 font-bold" : "text-slate-500"}`}>
                                    {hasUppercase ? <FaCheck size={10} /> : <FaTimes size={10} />}
                                    1 Uppercase letter
                                </div>
                                <div className={`flex items-center gap-1.5 ${hasLowercase ? "text-emerald-600 font-bold" : "text-slate-500"}`}>
                                    {hasLowercase ? <FaCheck size={10} /> : <FaTimes size={10} />}
                                    1 Lowercase letter
                                </div>
                                <div className={`flex items-center gap-1.5 ${hasNumber ? "text-emerald-600 font-bold" : "text-slate-500"}`}>
                                    {hasNumber ? <FaCheck size={10} /> : <FaTimes size={10} />}
                                    1 Number (0-9)
                                </div>
                            </div>
                        </div>

                        {/* Confirm Password */}
                        <TextInput
                            label="Confirm New Password"
                            name="confirmPassword"
                            type={showConfirmPassword ? "text" : "password"}
                            value={confirmPassword}
                            placeholder="Re-enter new password"
                            required
                            icon={<FaCheckCircle />}
                            disabled={loading}
                            autoComplete="new-password"
                            error={
                                validationError && (!confirmPassword || newPassword !== confirmPassword)
                                    ? validationError
                                    : ""
                            }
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
                                    title={showConfirmPassword ? "Hide password" : "Show password"}
                                >
                                    {showConfirmPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                                </button>
                            }
                        />

                        {/* Match Indicator */}
                        {confirmPassword && (
                            <div className={`text-xs font-semibold flex items-center gap-1.5 ${passwordsMatch ? "text-emerald-600" : "text-red-500"}`}>
                                {passwordsMatch ? <FaCheck size={11} /> : <FaTimes size={11} />}
                                {passwordsMatch ? "Passwords match" : "Passwords do not match"}
                            </div>
                        )}

                        {/* Submit Button */}
                        <div className="pt-2">
                            <Button
                                text={loading ? "Updating Password..." : "Confirm & Update Password"}
                                type="submit"
                                size="lg"
                                variant="primary"
                                width="100%"
                                disabled={loading || !isPasswordValid || !passwordsMatch}
                                className="!bg-gradient-to-r !from-blue-700 !to-blue-500 hover:!from-blue-800 hover:!to-blue-600 !shadow-md !shadow-blue-500/20 disabled:opacity-50"
                            />
                        </div>

                        {/* Cancel / Return to Login */}
                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={handleBackToLogin}
                                disabled={loading}
                                className="w-full flex items-center justify-center gap-2 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors focus:outline-none cursor-pointer"
                            >
                                <FaArrowLeft size={10} /> Back to Login
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default ForcePasswordReset;
