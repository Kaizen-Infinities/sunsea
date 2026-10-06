import apiClient from "../api/apiClient";
import config from "../api/config";
import type {
  SalesRep,
  SalesRepFormData,
  AllocatedCustomer,
  AvailableCustomer,
} from "../types/salesRep.types";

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
    const response = await apiClient.get(`${config.salesRep.base}/customers-by-areas`, {
      params: {
        areas: params.areas?.join(","),
        city: params.city,
        search: params.search,
      },
    });
    return response.data?.data || response.data || [];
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
    const response = await apiClient.get(`${config.salesRep.base}/${id}/available-customers`, { params });
    return response.data?.data || response.data || [];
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

  fetchDailyEntries: async (id: string, date: string): Promise<any> => {
    const response = await apiClient.get(`${config.salesRep.base}/${id}/daily-entries`, {
      params: { date },
    });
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
    }
  ): Promise<any> => {
    const response = await apiClient.post(`${config.salesRep.base}/${id}/handovers`, payload);
    return response.data?.data || response.data;
  },
};

export default salesRepService;
