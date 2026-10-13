import React, { useState, useEffect } from "react";
import CommonViewModal from "../../../components/ui/CommonViewModal/CommonViewModal";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import { employeeService } from "../../../services/employeeService";
import { roleService } from "../../../services/roleService";

interface MachineViewModalProps {
    show: boolean;
    onHide: () => void;
    machine: any;
    employees?: any[];
}

const MachineViewModal: React.FC<MachineViewModalProps> = ({ show, onHide, machine, employees }) => {
    const [inchargeInfo, setInchargeInfo] = useState<{
        name: string;
        role: string;
        code?: string;
    } | null>(null);

    useEffect(() => {
        if (!show || !machine) {
            setInchargeInfo(null);
            return;
        }

        // 1. Direct machine.operator data from backend
        if (machine.operator) {
            setInchargeInfo({
                name: machine.operator.fullName || "",
                role: machine.operator.roleName || "",
                code: machine.operator.empCode || "",
            });
            return;
        }

        if (!machine.operatorId) {
            setInchargeInfo(null);
            return;
        }

        let cancelled = false;

        const resolveIncharge = async () => {
            // 2. Search in passed employees array
            let emp = employees?.find((e: any) =>
                String(e.id) === String(machine.operatorId) || String(e.empCode) === String(machine.operatorId)
            );

            // 3. If not found in prop, fetch via employeeService
            if (!emp) {
                try {
                    const res: any = await employeeService.fetchById(String(machine.operatorId));
                    emp = res?.data || res;
                } catch {
                    try {
                        const allRes = await employeeService.fetchAll({ limit: 1000 });
                        const list = Array.isArray(allRes) ? allRes : (allRes?.data || allRes?.employees || []);
                        emp = list.find((e: any) =>
                            String(e.id) === String(machine.operatorId) || String(e.empCode) === String(machine.operatorId)
                        );
                    } catch {
                        // ignore
                    }
                }
            }

            if (cancelled) return;

            if (emp) {
                let roleName = emp.role?.name || emp.user?.role?.name || "";
                if (!roleName && emp.roleId) {
                    try {
                        const rolesRes: any = await roleService.fetchAll({ limit: 100 });
                        const roleList = Array.isArray(rolesRes) ? rolesRes : (rolesRes?.roles || rolesRes?.data?.roles || rolesRes?.data || []);
                        const r = roleList.find((role: any) => String(role.id) === String(emp.roleId));
                        if (r) roleName = r.name;
                    } catch {
                        // ignore
                    }
                }

                if (!cancelled) {
                    setInchargeInfo({
                        name: emp.fullName || emp.name || "",
                        role: roleName,
                        code: emp.empCode || "",
                    });
                }
            } else if (!cancelled) {
                setInchargeInfo(null);
            }
        };

        resolveIncharge();

        return () => {
            cancelled = true;
        };
    }, [show, machine, employees]);

    if (!machine) return null;

    const inchargeRole = inchargeInfo?.role || machine.operator?.roleName;
    const inchargeName = inchargeInfo?.name || machine.operator?.fullName;
    const inchargeCode = inchargeInfo?.code || machine.operator?.empCode;

    const sections = [
        {
            title: "General Information",
            fields: [
                { label: "Status", value: <StatusBadge status={machine.isActive ? "ACTIVE" : "INACTIVE"} /> },
            ]
        },
        {
            title: "Incharge Details",
            fields: [
                {
                    label: "Incharge Role",
                    value: inchargeRole ? (
                        <span className="font-semibold text-ink">{inchargeRole}</span>
                    ) : (
                        <span className="text-ink-subtle italic">Not Assigned</span>
                    )
                },
                {
                    label: "Machine Incharge",
                    value: inchargeName ? (
                        <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink">{inchargeName}</span>
                            {inchargeCode && (
                                <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-card-2 border border-line-soft text-ink-subtle">
                                    {inchargeCode}
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="text-ink-subtle italic">Not Assigned</span>
                    )
                },
            ]
        },
        {
            title: "Technical Specifications",
            fields: [
                { label: "Type", value: machine.machineType || "N/A" },
                { label: "Technology", value: machine.technologyType || "N/A" },
                { label: "Target Temp", value: machine.targetTemperature ? `${machine.targetTemperature} °C` : "N/A" },
            ]
        }
    ];

    return (
        <CommonViewModal
            show={show}
            onHide={onHide}
            modalTitle="Machine Details"
            avatarText={machine.machineName ? machine.machineName.charAt(0).toUpperCase() : "M"}
            headerTitle={machine.machineName}
            headerSubtitle={`ID: ${machine.machineId}`}
            sections={sections}
        />
    );
};

export default MachineViewModal;
