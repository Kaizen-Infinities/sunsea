import apiClient from "../api/apiClient";
import config from "../api/config";
import type {
  SalesRep,
  SalesRepFormData,
  AllocatedCustomer,
  AvailableCustomer,
} from "../types/salesRep.types";

function getStrVal(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (typeof v === "object") {
    return (v.label || v.value || v.name || v.city || v.title || "").toString().trim();
  }
  return String(v).trim();
}

function parseCustomerForSalesRep(c: any): AvailableCustomer {
  let city = "";
  let state = "";
  let pincode = "";
  let addressLine = "";

  if (Array.isArray(c.addresses) && c.addresses.length > 0) {
    for (const a of c.addresses) {
      let raw = a.address || a;
      if (typeof raw === "string") {
        try { raw = JSON.parse(raw); } catch { raw = {}; }
      }
      const inner = (raw.address && typeof raw.address === "object") ? raw.address : raw;
      const cVal = getStrVal(inner.city || inner.billingCity || inner.town || inner.district || raw.city || a.label);
      const sVal = getStrVal(inner.state || inner.billingState || raw.state || a.state_code);
      const pVal = getStrVal(inner.pincode || inner.zip || raw.pincode);
      const aVal = getStrVal(inner.addressLine1 || inner.addressLine || inner.address1 || raw.addressLine1);

      if (!city && cVal && !cVal.toLowerCase().startsWith("address")) city = cVal;
      if (!state && sVal) state = sVal;
      if (!pincode && pVal) pincode = pVal;
      if (!addressLine && aVal) addressLine = aVal;
    }
  }

  if (!city) city = getStrVal(c.billingCity || c.city || c.town || c.district);
  if (!state) state = getStrVal(c.billingState || c.state);
  if (!pincode) pincode = getStrVal(c.billingPincode || c.pincode);
  if (!addressLine) addressLine = getStrVal(c.billingAddressLine1 || c.addressLine1 || c.address);

  let primaryMobile = "";
  if (Array.isArray(c.mobile) && c.mobile.length > 0) {
    primaryMobile = c.mobile[0]?.number || c.mobile[0]?.value || "";
  } else if (typeof c.mobile === "string") {
    primaryMobile = c.mobile;
  }

  return {
    id: c.id,
    customerCode: c.customerCode || "",
    firmName: c.firmName || "",
    displayName: c.displayName || "",
    mobile: primaryMobile,
    email: c.email || "",
    gstin: c.gstin || "",
    city: city.trim(),
    state: state.trim(),
    pincode: pincode.trim(),
    addressLine: addressLine.trim(),
    outstandingAmount: Number(c.outstandingAmount || 0),
    ledgerId: c.accountLedger?.id || null,
    status: c.status || "Active",
    customerType: c.customerType?.name || "",
    customerGrade: c.customerGrade?.name || "",
  };
}

export const salesRepService = {
  fetchAll: async (params?: {
    search?: string;
    status?: string;
    region?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc" | "default";
    page?: number;
    pageSize?: number;
  }): Promise<{ data: SalesRep[]; total: number; page: number; pageSize: number; totalPages: number }> => {
    const response = await apiClient.get(config.salesRep.base, { params });
    return response.data?.data || response.data;
  },

  fetchById: async (id: string): Promise<SalesRep & { allocatedCustomers: { allocationId: string; allocatedDate: string; status: string; customer: AllocatedCustomer }[] }> => {
    const response = await apiClient.get(`${config.salesRep.base}/${id}`);
    return response.data?.data || response.data;
  },

  create: async (data: SalesRepFormData): Promise<SalesRep> => {
    const response = await apiClient.post(config.salesRep.base, data);
    return response.data?.data || response.data;
  },

  update: async (id: string, data: Partial<SalesRepFormData>): Promise<SalesRep> => {
    const response = await apiClient.put(`${config.salesRep.base}/${id}`, data);
    return response.data?.data || response.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`${config.salesRep.base}/${id}`);
  },

  fetchNextCode: async (): Promise<string> => {
    const response = await apiClient.get(config.salesRep.nextCode);
    return response.data?.data?.repCode || "";
  },

  fetchCustomersByAreas: async (params: {
    areas?: string[];
    city?: string;
    search?: string;
  }): Promise<AvailableCustomer[]> => {
    try {
      const response = await apiClient.get(`${config.salesRep.base}/customers-by-areas`, {
        params: {
          areas: params.areas?.join(","),
          city: params.city,
          search: params.search,
        },
      });
      const data = response.data?.data || response.data || [];
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    } catch {
      // fallback to customer base endpoint
    }

    // Fallback: Query standard customer endpoint
    try {
      const custRes = await apiClient.get(config.customer.base, {
        params: { limit: 1000, status: "Active" },
      });
      const rawList: any[] = custRes.data?.data?.customers || custRes.data?.customers || custRes.data?.data || custRes.data || [];
      const parsed = rawList.map(parseCustomerForSalesRep);

      let filtered = parsed;
      const areaList = (params.areas || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
      if (areaList.length > 0) {
        filtered = filtered.filter((c) => {
          const cCity = (c.city || "").toLowerCase().trim();
          const cAddr = (c.addressLine || "").toLowerCase().trim();
          const cFirm = (c.firmName || "").toLowerCase().trim();
          const cDisplay = (c.displayName || "").toLowerCase().trim();
          return areaList.some((area) =>
            (cCity && (cCity.includes(area) || area.includes(cCity))) ||
            cAddr.includes(area) ||
            cFirm.includes(area) ||
            cDisplay.includes(area)
          );
        });
      }

      if (params.city && params.city.trim()) {
        const cTerm = params.city.trim().toLowerCase();
        filtered = filtered.filter((c) =>
          (c.city && c.city.toLowerCase().includes(cTerm)) ||
          c.addressLine?.toLowerCase().includes(cTerm) ||
          c.firmName?.toLowerCase().includes(cTerm)
        );
      }

      if (params.search && params.search.trim()) {
        const sTerm = params.search.trim().toLowerCase();
        filtered = filtered.filter((c) =>
          c.firmName?.toLowerCase().includes(sTerm) ||
          c.displayName?.toLowerCase().includes(sTerm) ||
          c.customerCode?.toLowerCase().includes(sTerm) ||
          c.gstin?.toLowerCase().includes(sTerm)
        );
      }

      return filtered;
    } catch {
      return [];
    }
  },

  fetchAllocatedCustomers: async (
    id: string,
    params?: { search?: string; city?: string }
  ): Promise<AllocatedCustomer[]> => {
    const response = await apiClient.get(`${config.salesRep.base}/${id}/allocated-customers`, { params });
    return response.data?.data || response.data || [];
  },

  fetchAvailableCustomers: async (
    id: string,
    params?: { search?: string; city?: string; onlyAssignedAreas?: boolean }
  ): Promise<AvailableCustomer[]> => {
    try {
      const response = await apiClient.get(`${config.salesRep.base}/${id}/available-customers`, { params });
      const data = response.data?.data || response.data || [];
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    } catch {
      // fallback
    }

    try {
      const [allCustRes, allocated] = await Promise.all([
        apiClient.get(config.customer.base, { params: { limit: 1000, status: "Active" } }),
        apiClient.get(`${config.salesRep.base}/${id}/allocated-customers`).catch(() => ({ data: [] })),
      ]);
      const rawList: any[] = allCustRes.data?.data?.customers || allCustRes.data?.customers || allCustRes.data?.data || allCustRes.data || [];
      const allocatedData: any[] = allocated.data?.data || allocated.data || [];
      const allocatedIds = new Set(allocatedData.map((a: any) => String(a.customerId || a.id)));

      const parsed = rawList
        .filter((c) => !allocatedIds.has(String(c.id)))
        .map(parseCustomerForSalesRep);

      let filtered = parsed;
      if (params?.city && params.city.trim()) {
        const cTerm = params.city.trim().toLowerCase();
        filtered = filtered.filter((c) =>
          (c.city && c.city.toLowerCase().includes(cTerm)) ||
          c.addressLine?.toLowerCase().includes(cTerm) ||
          c.firmName?.toLowerCase().includes(cTerm)
        );
      }

      if (params?.search && params.search.trim()) {
        const sTerm = params.search.trim().toLowerCase();
        filtered = filtered.filter((c) =>
          c.firmName?.toLowerCase().includes(sTerm) ||
          c.displayName?.toLowerCase().includes(sTerm) ||
          c.customerCode?.toLowerCase().includes(sTerm) ||
          c.gstin?.toLowerCase().includes(sTerm)
        );
      }

      return filtered;
    } catch {
      return [];
    }
  },

  allocateCustomers: async (
    id: string,
    customerIds: string[]
  ): Promise<{ success: boolean; allocatedCount: number; message: string }> => {
    const response = await apiClient.post(`${config.salesRep.base}/${id}/allocate-customers`, { customerIds });
    return response.data?.data || response.data;
  },

  removeCustomers: async (
    id: string,
    customerIds: string[]
  ): Promise<{ success: boolean; removedCount: number; message: string }> => {
    const response = await apiClient.post(`${config.salesRep.base}/${id}/remove-customers`, { customerIds });
    return response.data?.data || response.data;
  },

  fetchMyCustomers: async (params?: { salesRepId?: string }): Promise<AllocatedCustomer[]> => {
    const response = await apiClient.get(config.salesRep.myCustomers, { params });
    return response.data?.data || response.data || [];
  },

  fetchCollectionEntries: async (
    id: string,
    paymentMode?: string
  ): Promise<{
    salesRep: { id: string; repCode: string; fullName: string };
    paymentMode: string;
    totalAmount: number;
    count: number;
    entries: Array<{
      id: string;
      entryDate: string;
      customerId: string;
      customerCode: string;
      customerName: string;
      paymentMode: string;
      collectedAmount: number;
      referenceNo?: string | null;
      chequePhotoUrl?: string | null;
      remarks?: string | null;
    }>;
  }> => {
    const response = await apiClient.get(`${config.salesRep.base}/${id}/collection-entries`, {
      params: paymentMode ? { paymentMode } : undefined,
    });
    return response.data?.data || response.data;
  },

  fetchDailyEntries: async (id: string, date: string): Promise<any> => {
    const response = await apiClient.get(`${config.salesRep.base}/${id}/daily-entries`, {
      params: { date },
    });
    return response.data?.data || response.data;
  },

  uploadChequePhoto: async (
    id: string,
    file: File
  ): Promise<{ url: string; fileId: string }> => {
    const formData = new FormData();
    formData.append("chequePhoto", file);
    const response = await apiClient.post(
      `${config.salesRep.base}/${id}/daily-entries/upload-cheque`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return response.data?.data || response.data;
  },

  saveDailyEntries: async (
    id: string,
    payload: { date: string; entries: any[] }
  ): Promise<any> => {
    const response = await apiClient.post(`${config.salesRep.base}/${id}/daily-entries`, payload);
    return response.data?.data || response.data;
  },

  deleteDailyEntry: async (id: string, entryId: string): Promise<void> => {
    await apiClient.delete(`${config.salesRep.base}/${id}/daily-entries/${entryId}`);
  },

  fetchReminders: async (
    id?: string,
    params?: { startDate?: string; endDate?: string; search?: string }
  ): Promise<any[]> => {
    const url = id && id !== "all" 
      ? `${config.salesRep.base}/${id}/reminders` 
      : `${config.salesRep.base}/reminders`;
    const response = await apiClient.get(url, { params: { ...params, repId: id !== "all" ? id : undefined } });
    return response.data?.data || response.data || [];
  },

  resolveReminder: async (entryId: string, repId?: string): Promise<any> => {
    const url = repId && repId !== "all"
      ? `${config.salesRep.base}/${repId}/reminders/${entryId}/resolve`
      : `${config.salesRep.base}/reminders/${entryId}/resolve`;
    const response = await apiClient.put(url);
    return response.data?.data || response.data;
  },

  createReminder: async (payload: {
    customerId: string;
    promisedDate: string;
    salesRepId?: string | null;
    remarks?: string | null;
  }): Promise<any> => {
    const response = await apiClient.post(`${config.salesRep.base}/reminders`, payload);
    return response.data?.data || response.data;
  },

  fetchInHandBalance: async (id: string): Promise<any> => {
    const response = await apiClient.get(`${config.salesRep.base}/${id}/in-hand-balance`);
    return response.data?.data || response.data;
  },

  recordHandover: async (
    id: string,
    payload: {
      amount?: number;
      expenseAmount?: number;
      date: string;
      transferredTo?: string;
      paymentMode?: string;
      referenceNo?: string | null;
      remarks?: string | null;
      expenseRemarks?: string | null;
      chequeEntryIds?: string[];
    }
  ): Promise<any> => {
    const response = await apiClient.post(`${config.salesRep.base}/${id}/handovers`, payload);
    return response.data?.data || response.data;
  },

  fetchChequeTransfers: async (params?: {
    salesRepId?: string;
    status?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  }): Promise<any> => {
    const response = await apiClient.get(`${config.salesRep.base}/cheques`, { params });
    return response.data?.data || response.data;
  },

  updateChequeStatus: async (
    entryId: string,
    payload: {
      status: "CHEQUE_PENDING" | "CHEQUE_HANDED_OVER" | "CHEQUE_APPROVED" | "CHEQUE_REJECTED";
      remarks?: string | null;
    }
  ): Promise<any> => {
    const response = await apiClient.put(`${config.salesRep.base}/cheques/${entryId}/status`, payload);
    return response.data?.data || response.data;
  },
};

export default salesRepService;
