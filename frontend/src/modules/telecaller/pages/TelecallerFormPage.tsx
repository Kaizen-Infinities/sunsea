import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import BackButton from "../../../components/ui/BackButton/BackButton";
import CustomButton from "../../../components/ui/Button/Button";
import TextInput from "../../../components/form/TextInput/TextInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import RecordAuditInfo, { type AuditData } from "../../../components/ui/RecordAuditInfo/RecordAuditInfo";
import { telecallerService } from "../../../services/telecallerService";
import { employeeService } from "../../../services/employeeService";

export const TelecallerFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);

  const [telecallerCode, setTelecallerCode] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");
  const [remarks, setRemarks] = useState("");
  const [auditData, setAuditData] = useState<AuditData | null>(null);

  useEffect(() => {
    const loadInit = async () => {
      setLoading(true);
      try {
        const [empRes, tcListRes] = await Promise.all([
          employeeService.fetchAll({ limit: 500 }).catch(() => null),
          !isEdit ? telecallerService.getAll({ pageSize: 500 }).catch(() => null) : Promise.resolve(null),
        ]);
        const rawEmpList = Array.isArray(empRes)
          ? empRes
          : empRes?.employees || empRes?.data || [];
        const existingEmpIds = new Set(
          (tcListRes?.data || []).map((t: any) => String(t.employeeId))
        );
        const empList = isEdit
          ? rawEmpList
          : rawEmpList.filter((emp: any) => !existingEmpIds.has(String(emp.id)));
        setEmployees(empList);

        if (isEdit && id) {
          const tc: any = await telecallerService.getById(id);
          setTelecallerCode(tc.telecallerCode);
          setEmployeeId(String(tc.employeeId));
          setStatus((tc.status as "Active" | "Inactive") || "Active");
          setRemarks(tc.remarks || "");
          setAuditData({
            createdBy: tc.createdByName || tc.createdBy,
            createdAt: tc.createdAt,
            editHistory: tc.editHistory || [],
          });
        } else {
          const nextCode = await telecallerService.getNextCode();
          setTelecallerCode(nextCode);
        }
      } catch {
        toast.error("Failed to load telecaller data");
      } finally {
        setLoading(false);
      }
    };
    loadInit();
  }, [id, isEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telecallerCode.trim() || (!isEdit && !employeeId)) {
      toast.error("Telecaller code and employee are required");
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && id) {
        await telecallerService.update(id, { telecallerCode: telecallerCode.trim(), status, remarks });
        toast.success("Telecaller updated");
      } else {
        await telecallerService.create({
          telecallerCode: telecallerCode.trim(),
          employeeId,
          status,
          remarks,
        });
        toast.success("Telecaller created");
      }
      navigate("/telecallers");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save telecaller");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20">
        <CommonLoader />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-ink">
              {isEdit ? "Edit Telecaller" : "Add Telecaller"}
            </h1>
            {isEdit && telecallerCode && (
              <span className="text-sm font-semibold text-accent">*{telecallerCode}</span>
            )}
          </div>
          {isEdit && auditData && (
            <RecordAuditInfo auditData={auditData} title={`Telecaller (${telecallerCode})`} />
          )}
        </div>
        <BackButton to="/telecallers" />
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-sm"
      >
        <TextInput
          label="Telecaller Code"
          name="telecallerCode"
          value={telecallerCode}
          onChange={(e) => setTelecallerCode(e.target.value)}
          required
        />

        <SelectInput
          label="Employee *"
          name="employeeId"
          value={employeeId}
          disabled={isEdit}
          onChange={(e) => setEmployeeId(e.target.value)}
          options={[
            { value: "", label: "Select Employee..." },
            ...employees.map((emp: any) => ({
              value: String(emp.id),
              label: `${emp.fullName} (${emp.empCode})`,
            })),
          ]}
        />

        <SelectInput
          label="Status"
          name="status"
          value={status}
          onChange={(e) => setStatus(e.target.value as "Active" | "Inactive")}
          options={[
            { value: "Active", label: "Active" },
            { value: "Inactive", label: "Inactive" },
          ]}
        />

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-subtle">
            Remarks
          </label>
          <textarea
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className="w-full rounded-lg border border-line bg-card-2 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <CustomButton
            type="button"
            variant="secondary"
            text="Cancel"
            onClick={() => navigate("/telecallers")}
          />
          <CustomButton
            type="submit"
            variant="primary"
            text={submitting ? "Saving..." : isEdit ? "Update Telecaller" : "Create Telecaller"}
            disabled={submitting}
          />
        </div>
      </form>
    </div>
  );
};

export default TelecallerFormPage;
