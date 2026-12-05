import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import TextInput from "../../../components/form/TextInput/TextInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import RecordAuditInfo, { type AuditData } from "../../../components/ui/RecordAuditInfo/RecordAuditInfo";
import { telecallerService } from "../../../services/telecallerService";
import { employeeService } from "../../../services/employeeService";

interface TelecallerFormModalProps {
  show: boolean;
  telecallerId?: string | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const TelecallerFormModal: React.FC<TelecallerFormModalProps> = ({
  show,
  telecallerId,
  onClose,
  onSuccess,
}) => {
  const isEdit = Boolean(telecallerId);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);

  const [telecallerCode, setTelecallerCode] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");
  const [remarks, setRemarks] = useState("");
  const [auditData, setAuditData] = useState<AuditData | null>(null);

  useEffect(() => {
    if (!show) return;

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

        if (isEdit && telecallerId) {
          const tc: any = await telecallerService.getById(telecallerId);
          setTelecallerCode(tc.telecallerCode || "");
          setEmployeeId(String(tc.employeeId || ""));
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
          setEmployeeId("");
          setStatus("Active");
          setRemarks("");
          setAuditData(null);
        }
      } catch {
        toast.error("Failed to load telecaller data");
      } finally {
        setLoading(false);
      }
    };

    loadInit();
  }, [show, telecallerId, isEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telecallerCode.trim() || (!isEdit && !employeeId)) {
      toast.error("Telecaller code and employee are required");
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && telecallerId) {
        await telecallerService.update(telecallerId, {
          telecallerCode: telecallerCode.trim(),
          status,
          remarks,
        });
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
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save telecaller");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title={
        <div className="flex items-center gap-2">
          <span>{isEdit ? "Edit Telecaller" : "Add Telecaller"}</span>
          {isEdit && telecallerCode && (
            <span className="text-sm font-semibold text-accent">*{telecallerCode}</span>
          )}
        </div>
      }
      maxWidth="md"
    >
      {loading ? (
        <div className="py-10">
          <CommonLoader />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {isEdit && auditData && (
            <div className="border-b border-line pb-3">
              <RecordAuditInfo auditData={auditData} title={`Telecaller (${telecallerCode})`} />
            </div>
          )}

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
              onClick={onClose}
            />
            <CustomButton
              type="submit"
              variant="primary"
              text={submitting ? "Saving..." : isEdit ? "Update Telecaller" : "Create Telecaller"}
              disabled={submitting}
            />
          </div>
        </form>
      )}
    </CommonModal>
  );
};

export default TelecallerFormModal;
