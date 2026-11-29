import React, { useState, useEffect, useRef } from "react";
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
import { useFormKeyboardNav } from "../../../hooks/useFormKeyboardNav";
import { getImageUrl } from "../../../utils/ImageUrls";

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

    // Form ref for keyboard navigation
    const formRef = useRef<HTMLFormElement>(null);
    const handleFormNav = useFormKeyboardNav(formRef);

    // Auto-focus first input on mount
    useEffect(() => {
        const timer = setTimeout(() => {
            const first = formRef.current?.querySelector<HTMLElement>('input[name="newPassword"]');
            first?.focus();
        }, 250);
        return () => clearTimeout(timer);
    }, []);

    // Company logo resolution from API with robust fallback to /loaderimage.png and Logo
    const logoSrc = company?.logoUrl?.trim() ? getImageUrl(company.logoUrl) : "/loaderimage.png";
    const companyDisplayName = company?.companyName && company.companyName !== "Default Company" ? company.companyName : "Sun Sea ERP";

    const handleLogoError = (e: React.SyntheticEvent<HTMLImageElement>) => {
        const target = e.currentTarget;
        if (!target.src.endsWith("/loaderimage.png")) {
            target.src = "/loaderimage.png";
        } else {
            target.src = Logo;
        }
    };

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

    const handleKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
        const target = e.target as HTMLElement;
        const isConfirm = target?.getAttribute("name") === "confirmPassword" || (target as HTMLInputElement)?.name === "confirmPassword";

        if (e.key === "Enter" && isConfirm) {
            e.preventDefault();
            handleForceResetPassword(e);
            return;
        }

        handleFormNav(e);
    };

    return (
        <div className="min-h-screen flex flex-col min-[992px]:flex-row bg-slate-50 min-[992px]:bg-white">
            {/* ── DESKTOP BRANDING PANEL (>= 992px) ── */}
            <div
                className="hidden min-[992px]:flex min-[992px]:w-1/2 xl:w-[55%] min-h-screen flex-col justify-between relative overflow-hidden"
                style={{
                    background: "linear-gradient(135deg, #102a71 0%, #1a42a7 45%, #1565c0 100%)",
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
                <div className="relative z-10 flex flex-col h-full justify-between p-10 xl:p-14">
                    {/* Top Company Brand */}
                    <div className="flex items-center gap-3.5">
                        <div className="w-13 h-13 rounded-2xl bg-white/10 backdrop-blur-md p-2 flex items-center justify-center border border-white/20 shadow-lg shrink-0">
                            <img
                                src={logoSrc}
                                alt={companyDisplayName}
                                onError={handleLogoError}
                                className="w-full h-full object-contain filter drop-shadow"
                            />
                        </div>
                        <div>
                            <h2 className="text-white font-extrabold text-xl tracking-tight leading-tight">
                                {companyDisplayName}
                            </h2>
                            <p className="text-blue-200 text-xs font-semibold tracking-wide opacity-80 uppercase">
                                Account Security Setup
                            </p>
                        </div>
                    </div>

                    {/* Middle Info */}
                    <div className="my-auto py-8">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-blue-100 text-xs font-semibold mb-6 backdrop-blur-sm">
                            <FaShieldAlt className="text-cyan-300" />
                            <span>First-Time Security Policy</span>
                        </div>

                        <h1 className="text-4xl xl:text-5xl font-black text-white leading-[1.12] mb-5 tracking-tight">
                            Set Your New<br />Password
                        </h1>

                        <p className="text-blue-100 text-base leading-relaxed max-w-[500px] opacity-85">
                            For security purposes, this account requires a personalized password update on initial login. Once configured, you will use your new password to access all system features.
                        </p>
                    </div>

                    <div className="pt-6 border-t border-white/10 flex items-center justify-between text-blue-200 text-xs opacity-60">
                        <span>© {new Date().getFullYear()} {companyDisplayName}.</span>
                        <span>Security Center</span>
                    </div>
                </div>
            </div>

            {/* ── RIGHT ACTION PANEL (Responsive Card on <= 991px) ── */}
            <div className="flex-1 flex flex-col justify-center items-center min-h-screen px-4 py-8 sm:px-6 md:px-10 min-[992px]:px-12 xl:px-16 relative">
                {/* Ambient glow decoration for tablet / mobile view (<= 991px) */}
                <div className="min-[992px]:hidden absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[500px] h-[280px] bg-gradient-to-b from-blue-600/10 via-blue-500/5 to-transparent pointer-events-none blur-2xl" />

                {/* The Card on <= 991px / Container on >= 992px */}
                <div className="w-full max-w-[430px] sm:max-w-[460px] min-[992px]:max-w-[420px] bg-white min-[992px]:bg-transparent rounded-3xl min-[992px]:rounded-none shadow-xl shadow-slate-200/70 min-[992px]:shadow-none border border-slate-200/80 min-[992px]:border-none p-6 sm:p-9 min-[992px]:p-0 relative z-10 transition-all">
                    {/* Mobile & Tablet Header Brand (<= 991px only) */}
                    <div className="min-[992px]:hidden flex flex-col items-center text-center mb-6">
                        <div className="w-20 h-20 rounded-2xl bg-white shadow-md shadow-blue-500/10 border border-slate-100 p-2.5 flex items-center justify-center mb-3 group hover:scale-105 transition-transform duration-200">
                            <img
                                src={logoSrc}
                                alt={companyDisplayName}
                                onError={handleLogoError}
                                className="w-full h-full object-contain"
                            />
                        </div>

                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-100/90 text-[11px] font-extrabold text-blue-700 uppercase tracking-wider mb-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                            {companyDisplayName}
                        </div>
                    </div>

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
                    <form ref={formRef} onSubmit={handleForceResetPassword} onKeyDown={handleKeyDown} className="space-y-4" noValidate>
                        {/* New Password */}
                        <TextInput
                            label="New Password"
                            name="newPassword"
                            type={showPassword ? "text" : "password"}
                            value={newPassword}
                            placeholder="Enter new password"
                            required
                            autoFocus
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
                                    className="text-slate-400 hover:text-slate-600 focus:outline-none transition-colors cursor-pointer"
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
                                    className="text-slate-400 hover:text-slate-600 focus:outline-none transition-colors cursor-pointer"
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
                                className="!bg-gradient-to-r !from-blue-700 !to-blue-500 hover:!from-blue-800 hover:!to-blue-600 !shadow-md !shadow-blue-500/20 disabled:opacity-50 cursor-pointer font-bold tracking-wide"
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
