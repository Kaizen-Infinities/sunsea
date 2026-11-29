import React, { useState } from "react";
import {
  Briefcase,
  Mail,
  Phone,
  CalendarDays,
  BadgeCheck,
  ShieldCheck,
  Shield,
  MapPin,
  CreditCard,
  Lock,
  User,
  Copy,
  Check,
  Smartphone,
  Heart,
  Clock,
  Building,
  CheckCircle2,
  FileText,
} from "lucide-react";

import { useProfile } from "../../hooks/useProfile";
import { useAppSelector } from "../../hooks/reduxHooks";
import { formatDate, formatDateTime } from "../../utils/dateUtils";
import CommonLoader from "../../components/ui/Loader/CommonLoader";
import { getImageUrl } from "../../utils/ImageUrls";

const getInitials = (name?: string | null) => {
  if (!name) return "U";
  const parts = name.trim().split(" ").filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const calculateTenure = (dateStr?: string | Date | null) => {
  if (!dateStr) return null;
  const start = new Date(dateStr);
  if (isNaN(start.getTime())) return null;
  const now = new Date();
  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  if (months < 0) {
    years--;
    months += 12;
  }
  if (years > 0 && months > 0) return `${years} yr ${months} mo`;
  if (years > 0) return `${years} yr${years > 1 ? "s" : ""}`;
  if (months > 0) return `${months} month${months > 1 ? "s" : ""}`;
  const days = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return `${Math.max(1, days)} days`;
};

const ProfilePage: React.FC = () => {
  const { employee, loading } = useProfile();
  const { user: authUser } = useAppSelector((state) => state.auth);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string | null | undefined, key: string) => {
    if (!text || text === "—") return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (loading && !employee) {
    return <CommonLoader text="Loading Profile..." />;
  }

  // Resolve Profile Identity Values
  const fullName = employee?.fullName || authUser?.fullName || "User";
  const email = employee?.email || authUser?.email || "—";
  const mobile = employee?.mobile || "—";
  const empCode = employee?.empCode || "USER";
  const username = authUser?.username || employee?.user?.username || empCode;
  const status = (employee?.status || authUser?.status || "active").toUpperCase();
  const tenure = calculateTenure(employee?.dateOfJoining);

  // Avatar resolution
  const avatarUrl =
    employee?.photoUrl ||
    employee?.avatarUrl ||
    employee?.employeeProfile?.profilePicture ||
    authUser?.avatarUrl ||
    authUser?.profilePicture ||
    authUser?.photoUrl ||
    null;
  const avatarSrc = getImageUrl(avatarUrl);

  // Resolve Role Name cleanly
  const resolveRole = (): string => {
    const rawRole =
      employee?.role?.name ||
      employee?.roleName ||
      employee?.user?.role?.name ||
      employee?.user?.roleId ||
      authUser?.roleId ||
      (authUser?.isSuperAdmin ? "Super Admin" : null) ||
      employee?.designation?.name ||
      (typeof employee?.designation === "string" ? employee.designation : null);

    if (!rawRole) return "Admin";
    if (typeof rawRole === "string") {
      const cleaned = rawRole.replace(/^ROLE_/, "").replace(/_/g, " ").trim();
      return cleaned
        .toLowerCase()
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }
    return "Admin";
  };

  const roleName = resolveRole();

  // Resolve Department
  const departmentName =
    typeof employee?.department === "string"
      ? employee.department
      : employee?.department?.name || "Administration";

  // Resolve Designation
  const designationName =
    typeof employee?.designation === "string"
      ? employee.designation
      : employee?.designation?.name || roleName || "Employee";

  // Shift schedule info
  const shiftInfo = employee?.shift
    ? typeof employee.shift === "string"
      ? employee.shift
      : `${employee.shift.shiftName || "Standard"}${
          employee.shift.startTime && employee.shift.endTime
            ? ` (${employee.shift.startTime} - ${employee.shift.endTime})`
            : ""
        }`
    : "General Shift";

  // Present Address
  const presentAddress = [
    employee?.presentAddressLine1,
    employee?.presentAddressLine2,
    employee?.presentCity,
    employee?.presentState,
    employee?.presentPincode ? `PIN: ${employee.presentPincode}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  // Permanent Address
  const permanentAddress = [
    employee?.permanentAddressLine1,
    employee?.permanentAddressLine2,
    employee?.permanentCity,
    employee?.permanentState,
    employee?.permanentPincode ? `PIN: ${employee.permanentPincode}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4 pb-4 transition-colors duration-200">
      {/* ══════════════════════════════════════════════════════════════════
          HERO PROFILE BANNER (Clean Theme Surface — Gradient Free)
      ══════════════════════════════════════════════════════════════════ */}
      <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden">
        {/* Top Identity Row */}
        <div className="p-4 sm:px-6 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card">
          {/* Left: Avatar + Identity + Badges */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start md:items-center gap-4 text-center sm:text-left">
            {/* Avatar Frame */}
            <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-line bg-card-2 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
              {avatarUrl ? (
                <img
                  src={avatarSrc}
                  alt={fullName}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xl sm:text-2xl font-black text-teal-600 dark:text-teal-400">
                  {getInitials(fullName)}
                </span>
              )}
            </div>

            {/* Names & Badges */}
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
                  {fullName}
                </h1>
                <span title="Verified Account" className="inline-flex items-center">
                  <CheckCircle2 size={17} className="text-teal-600 dark:text-teal-400 shrink-0" />
                </span>

                {/* Status Badge */}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{status}</span>
                </span>

                {/* Role Badge */}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/20 shadow-2xs">
                  <ShieldCheck size={12} className="text-teal-600 dark:text-teal-400" />
                  <span>{roleName}</span>
                </span>

                {/* Employee Code Badge */}
                <button
                  type="button"
                  onClick={() => handleCopy(empCode, "banner-empCode")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-card-2 text-ink border border-line hover:border-teal-500/40 hover:bg-card transition-all cursor-pointer shadow-2xs"
                  title="Click to copy employee code"
                >
                  <Shield size={11} className="text-teal-600 dark:text-teal-400" />
                  <span>#{empCode}</span>
                  {copiedKey === "banner-empCode" ? (
                    <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy size={10} className="opacity-60" />
                  )}
                </button>
              </div>

              <p className="text-xs text-ink-subtle font-medium">
                <span className="font-mono text-teal-600 dark:text-teal-400 font-semibold">@{username}</span>
                <span className="mx-2 opacity-40">•</span>
                <span className="text-ink-muted">{departmentName}</span>
                <span className="mx-2 opacity-40">•</span>
                <span className="text-ink-muted">{designationName}</span>
              </p>
            </div>
          </div>

        </div>

        {/* Bottom Metadata Highlights Strip (4 Key Stats) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line bg-card-2/60 border-t border-line">
          <div className="px-4 py-2.5 sm:px-6 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/20 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Building size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider">Department</p>
              <p className="text-xs sm:text-sm font-bold text-ink truncate">{departmentName}</p>
            </div>
          </div>

          <div className="px-4 py-2.5 sm:px-6 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Briefcase size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider">Designation</p>
              <p className="text-xs sm:text-sm font-bold text-ink truncate">{designationName}</p>
            </div>
          </div>

          <div className="px-4 py-2.5 sm:px-6 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <CalendarDays size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider">Date of Joining</p>
              <p className="text-xs sm:text-sm font-bold text-ink truncate">
                {formatDate(employee?.dateOfJoining)}
                {tenure && (
                  <span className="ml-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    ({tenure})
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="px-4 py-2.5 sm:px-6 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Mail size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider">Official Email</p>
              <p className="text-xs sm:text-sm font-bold text-ink truncate" title={email}>
                {email}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          MAIN DETAILS GRID (6 Focused Cards with Micro-Icons)
          Balanced Whitespace — Fills Screen Gracefully without Scrolling
      ══════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* ── CARD 1: Job & Organization ── */}
        <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-card-2/50">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/20 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Briefcase size={14} />
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-ink">Job & Organization</h2>
            </div>
            <span className="text-[10px] text-ink-subtle">Employment terms</span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 flex-1">
            <IconItem
              icon={<Building size={13} />}
              colorClass="text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/20"
              label="Department"
              value={departmentName}
            />
            <IconItem
              icon={<Briefcase size={13} />}
              colorClass="text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20"
              label="Designation"
              value={designationName}
            />
            <IconItem
              icon={<ShieldCheck size={13} />}
              colorClass="text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/20"
              label="System Role"
              value={roleName}
            />
            <IconItem
              icon={<Clock size={13} />}
              colorClass="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20"
              label="Shift Schedule"
              value={shiftInfo}
            />
            <IconItem
              icon={<CalendarDays size={13} />}
              colorClass="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20"
              label="Date of Joining"
              value={formatDate(employee?.dateOfJoining)}
            />
            <IconItem
              icon={<Clock size={13} />}
              colorClass="text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/20"
              label="Tenure"
              value={tenure || "New Joiner"}
            />
            <IconItem
              icon={<FileText size={13} />}
              colorClass="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
              label="Employment Type"
              value={employee?.employeeType ? String(employee.employeeType).replace(/_/g, " ") : "Permanent"}
              colSpan={2}
            />
          </div>
        </div>

        {/* ── CARD 2: Contact & Emergency ── */}
        <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-card-2/50">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Phone size={14} />
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-ink">Contact & Emergency</h2>
            </div>
            <span className="text-[10px] text-ink-subtle">Reachable lines</span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 flex-1">
            <IconItem
              icon={<Mail size={13} />}
              colorClass="text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20"
              label="Official Email"
              value={email}
              colSpan={2}
              copyable
              onCopy={() => handleCopy(email, "officialEmail")}
              isCopied={copiedKey === "officialEmail"}
            />
            <IconItem
              icon={<Phone size={13} />}
              colorClass="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20"
              label="Mobile Number"
              value={mobile}
              copyable
              onCopy={() => handleCopy(mobile, "mobile")}
              isCopied={copiedKey === "mobile"}
            />
            <IconItem
              icon={<Smartphone size={13} />}
              colorClass="text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/20"
              label="Personal Mobile"
              value={employee?.personalMobile || "—"}
              copyable={Boolean(employee?.personalMobile)}
              onCopy={() => handleCopy(employee?.personalMobile, "personalMobile")}
              isCopied={copiedKey === "personalMobile"}
            />

            {/* Emergency Contact Box */}
            <div className="col-span-2 mt-0.5 p-3 rounded-xl bg-card-2/80 border border-line-soft space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Heart size={12} className="text-rose-500 shrink-0" />
                <span>Primary Emergency Contact</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-[9px] text-ink-subtle uppercase block font-semibold">Name</span>
                  <span className="font-semibold text-ink text-xs truncate block">
                    {employee?.emergencyContactName || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] text-ink-subtle uppercase block font-semibold">Relation</span>
                  <span className="font-semibold text-ink text-xs truncate block">
                    {employee?.emergencyContactRelationship || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] text-ink-subtle uppercase block font-semibold">Phone</span>
                  <div className="flex items-center gap-1">
                    <span className="font-semibold text-ink font-mono text-xs truncate block">
                      {employee?.emergencyContactNumber || "—"}
                    </span>
                    {employee?.emergencyContactNumber && (
                      <button
                        type="button"
                        onClick={() => handleCopy(employee.emergencyContactNumber, "emPhone")}
                        className="text-ink-subtle hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer"
                        title="Copy Emergency Phone"
                      >
                        {copiedKey === "emPhone" ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── CARD 3: Personal & Family ── */}
        <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-card-2/50">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <User size={14} />
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-ink">Personal & Family</h2>
            </div>
            <span className="text-[10px] text-ink-subtle">Attributes & relations</span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 flex-1">
            <IconItem
              icon={<CalendarDays size={13} />}
              colorClass="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20"
              label="Date of Birth"
              value={formatDate(employee?.dateOfBirth)}
            />
            <IconItem
              icon={<User size={13} />}
              colorClass="text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/20"
              label="Gender"
              value={employee?.gender ? String(employee.gender).toUpperCase() : "—"}
            />
            <IconItem
              icon={<Heart size={13} />}
              colorClass="text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20"
              label="Blood Group"
              value={employee?.bloodGroup || "—"}
            />
            <IconItem
              icon={<User size={13} />}
              colorClass="text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/20"
              label="Marital Status"
              value={employee?.maritalStatus ? String(employee.maritalStatus).toUpperCase() : "—"}
            />
            <IconItem
              icon={<User size={13} />}
              colorClass="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
              label="Father's Name"
              value={employee?.fatherName || "—"}
            />
            <IconItem
              icon={<User size={13} />}
              colorClass="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
              label="Mother's Name"
              value={employee?.motherName || "—"}
            />
            {employee?.spouseName && (
              <IconItem
                icon={<Heart size={13} />}
                colorClass="text-pink-700 dark:text-pink-400 bg-pink-50 dark:bg-pink-500/10 border-pink-200 dark:border-pink-500/20"
                label="Spouse Name"
                value={employee.spouseName}
                colSpan={2}
              />
            )}
          </div>
        </div>

        {/* ── CARD 4: Residential Address ── */}
        <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-card-2/50">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                <MapPin size={14} />
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-ink">Residential Address</h2>
            </div>
            <span className="text-[10px] text-ink-subtle">Residence records</span>
          </div>

          <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
            <div className="p-3 rounded-xl bg-card-2/80 border border-line-soft space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-ink">
                <MapPin size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Present Address</span>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">
                {presentAddress || "No present address on record."}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-card-2/80 border border-line-soft space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-ink">
                <Building size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Permanent Address</span>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">
                {permanentAddress || "No permanent address on record."}
              </p>
            </div>
          </div>
        </div>

        {/* ── CARD 5: Identity & Bank Details ── */}
        <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-card-2/50">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <CreditCard size={14} />
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-ink">Identity & Bank Details</h2>
            </div>
            <span className="text-[10px] text-ink-subtle">Govt IDs & payroll</span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 flex-1">
            <IconItem
              icon={<BadgeCheck size={13} />}
              colorClass="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20"
              label="PAN Card"
              value={employee?.panNumber || "—"}
              isMono
              copyable={Boolean(employee?.panNumber)}
              onCopy={() => handleCopy(employee?.panNumber, "panNumber")}
              isCopied={copiedKey === "panNumber"}
            />
            <IconItem
              icon={<BadgeCheck size={13} />}
              colorClass="text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/20"
              label="Aadhaar Number"
              value={
                employee?.aadhaarNumber
                  ? employee.aadhaarNumber.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3")
                  : "—"
              }
              isMono
              copyable={Boolean(employee?.aadhaarNumber)}
              onCopy={() => handleCopy(employee?.aadhaarNumber, "aadhaarNumber")}
              isCopied={copiedKey === "aadhaarNumber"}
            />
            <IconItem
              icon={<Building size={13} />}
              colorClass="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20"
              label="Bank Name"
              value={employee?.bankName || "—"}
            />
            <IconItem
              icon={<CreditCard size={13} />}
              colorClass="text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/20"
              label="Bank Account"
              value={employee?.accountNumber || "—"}
              isMono
              copyable={Boolean(employee?.accountNumber)}
              onCopy={() => handleCopy(employee?.accountNumber, "accountNumber")}
              isCopied={copiedKey === "accountNumber"}
            />
            <IconItem
              icon={<FileText size={13} />}
              colorClass="text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/20"
              label="IFSC Code"
              value={employee?.ifscCode || "—"}
              isMono
              copyable={Boolean(employee?.ifscCode)}
              onCopy={() => handleCopy(employee?.ifscCode, "ifscCode")}
              isCopied={copiedKey === "ifscCode"}
            />
            <IconItem
              icon={<CreditCard size={13} />}
              colorClass="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
              label="Payment Mode"
              value={employee?.paymentMode || "Bank Transfer"}
            />
          </div>
        </div>

        {/* ── CARD 6: Security & Account ── */}
        <div className="bg-card rounded-2xl border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-card-2/50">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20 text-purple-700 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Lock size={14} />
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-ink">Security & Account</h2>
            </div>
            <span className="text-[10px] text-ink-subtle">ERP authentication</span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 flex-1">
            <IconItem
              icon={<User size={13} />}
              colorClass="text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/20"
              label="ERP Username"
              value={`@${username}`}
              isMono
              copyable
              onCopy={() => handleCopy(username, "username")}
              isCopied={copiedKey === "username"}
            />
            <IconItem
              icon={<ShieldCheck size={13} />}
              colorClass="text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20"
              label="Account Status"
              value={status}
            />
            <IconItem
              icon={<Clock size={13} />}
              colorClass="text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/20"
              label="Last Active Login"
              value={formatDateTime(authUser?.lastLoginAt) || "Current Session"}
            />
            <IconItem
              icon={<CalendarDays size={13} />}
              colorClass="text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20"
              label="Account Created"
              value={formatDate(employee?.createdAt || employee?.dateOfJoining)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// REUSABLE ICON DATA ITEM (Balanced 2-Column Row with Micro-Icon)
// ════════════════════════════════════════════════════════════════════════════
interface IconItemProps {
  icon: React.ReactNode;
  colorClass: string;
  label: string;
  value?: string | null;
  isMono?: boolean;
  copyable?: boolean;
  onCopy?: () => void;
  isCopied?: boolean;
  badge?: {
    text: string;
    color: string;
  };
  colSpan?: 1 | 2;
}

const IconItem: React.FC<IconItemProps> = ({
  icon,
  colorClass,
  label,
  value,
  isMono,
  copyable,
  onCopy,
  isCopied,
  badge,
  colSpan = 1,
}) => {
  const displayVal = value && value.trim() ? value : "—";
  const isEmpty = !value || value.trim() === "" || value === "—" || value === "-";

  return (
    <div className={`flex items-start gap-2.5 min-w-0 ${colSpan === 2 ? "col-span-2" : "col-span-1"}`}>
      {/* Micro-Icon Box */}
      <div
        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 ${colorClass}`}
      >
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <span className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider block truncate leading-tight">
          {label}
        </span>
        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
          {badge ? (
            <span
              className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md border ${badge.color}`}
            >
              {badge.text}
            </span>
          ) : (
            <span
              className={`text-xs font-semibold truncate block leading-snug ${
                isEmpty
                  ? "text-ink-subtle/50 italic"
                  : isMono
                  ? "font-mono text-ink tracking-tight"
                  : "text-ink"
              }`}
              title={displayVal}
            >
              {displayVal}
            </span>
          )}

          {copyable && !isEmpty && onCopy && (
            <button
              type="button"
              onClick={onCopy}
              className="p-0.5 rounded text-ink-subtle hover:text-teal-600 dark:hover:text-teal-400 hover:bg-card-2 transition-colors cursor-pointer shrink-0 opacity-60 hover:opacity-100"
              title={`Copy ${label}`}
            >
              {isCopied ? (
                <Check size={11} className="text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy size={11} />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
