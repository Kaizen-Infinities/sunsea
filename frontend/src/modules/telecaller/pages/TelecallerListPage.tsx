import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { FaPlus } from "react-icons/fa";
import CustomButton from "../../../components/ui/Button/Button";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import EditButton from "../../../components/ui/EditButton/EditButton";
import DeleteButton from "../../../components/ui/DeleteButton/DeleteButton";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { usePermission } from "../../../hooks/usePermission";
import { telecallerService } from "../../../services/telecallerService";
import type { Telecaller } from "../../../types/telecaller.types";
import TelecallerTabs from "../components/TelecallerTabs";
import TelecallerFormModal from "../components/TelecallerFormModal";

export const TelecallerListPage: React.FC = () => {
  const { can } = usePermission();
  const canCreate = can("telecallers.create");
  const canEdit = can("telecallers.edit");
  const canDelete = can("telecallers.delete");

  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<Telecaller | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const fetchTelecallers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await telecallerService.getAll({ page, pageSize: 20, search, status });
      setTelecallers(res.data || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotalItems(res.pagination?.total || 0);
    } catch {
      toast.error("Failed to fetch telecallers");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    fetchTelecallers();
  }, [fetchTelecallers]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await telecallerService.delete(deleteTarget.id);
      toast.success("Telecaller deleted");
      setDeleteTarget(null);
      fetchTelecallers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete telecaller");
    } finally {
      setDeleting(false);
    }
  };

  const columns: DataTableColumn<Telecaller>[] = [
    {
      header: "#",
      width: "50px",
      render: (_row, idx) => (page - 1) * 20 + idx + 1,
    },
    {
      header: "CODE",
      accessor: "telecallerCode",
      render: (r) => <span className="font-semibold text-accent">{r.telecallerCode}</span>,
    },
    {
      header: "TELECALLER NAME",
      render: (r) => (
        <div>
          <div className="font-medium text-ink">{r.employee?.fullName || "—"}</div>
          <div className="text-xs text-ink-subtle">{r.employee?.empCode}</div>
        </div>
      ),
    },
    {
      header: "TOTAL CALLS",
      align: "center",
      render: (r) => r._count?.callLogs ?? 0,
    },
    {
      header: "PENDING FOLLOW-UPS",
      align: "center",
      render: (r) => r._count?.followUps ?? 0,
    },
    {
      header: "STATUS",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      header: "ACTIONS",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {canEdit && (
            <EditButton
              onClick={() => {
                setEditingId(r.id);
                setFormModalOpen(true);
              }}
            />
          )}
          {canDelete && <DeleteButton onClick={() => setDeleteTarget(r)} />}
        </div>
      ),
    },
  ];

  return (
    <div>
      <TelecallerTabs />
      <div className="w-full px-4 pb-5 sm:px-5">
        <div className="w-full bg-card rounded-b-2xl shadow-sm border-x border-b border-line overflow-hidden">
          <div className="shrink-0 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 px-5 py-3.5 border-b border-line">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-ink">Telecallers Master</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-card-2 text-ink-subtle border border-line-soft">
                {totalItems}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-64">
                <SearchInput
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search telecaller code or name..."
                />
              </div>
              <div className="w-40">
                <SelectInput
                  name="status"
                  value={status}
                  noMargin
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: "All Status" },
                    { value: "Active", label: "Active" },
                    { value: "Inactive", label: "Inactive" },
                  ]}
                />
              </div>
              {canCreate && (
                <CustomButton
                  variant="primary"
                  icon={FaPlus}
                  text="Add Telecaller"
                  onClick={() => {
                    setEditingId(null);
                    setFormModalOpen(true);
                  }}
                />
              )}
            </div>
          </div>

          <DataTable
            columns={columns}
            data={telecallers}
            rowKey={(r) => r.id}
            loading={loading}
            emptyMessage="No telecallers found."
            pagination={{
              currentPage: page,
              totalPages,
              totalItems,
              pageSize: 20,
              onPageChange: setPage,
            }}
          />
        </div>

        <TelecallerFormModal
          show={formModalOpen}
          telecallerId={editingId}
          onClose={() => {
            setFormModalOpen(false);
            setEditingId(null);
          }}
          onSuccess={fetchTelecallers}
        />

        <CommonConfirmModal
          show={!!deleteTarget}
          title="Delete Telecaller"
          message={`Are you sure you want to delete ${deleteTarget?.employee?.fullName || deleteTarget?.telecallerCode}?`}
          confirmText="Delete"
          isLoading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </div>
  );
};

export default TelecallerListPage;
