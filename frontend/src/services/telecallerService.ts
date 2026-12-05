import apiClient from "../api/apiClient";
import type {
  Telecaller,
  TelecallerFormData,
  TelecallerCallLog,
  TelecallerFollowUp,
  TelecallerWorkspaceCustomer,
  TelecallerDashboardResponse,
  TelecallerReportRow,
} from "../types/telecaller.types";

const BASE_URL = "/telecallers";

export const telecallerService = {
  async getNextCode(): Promise<string> {
    const res = await apiClient.get(`${BASE_URL}/next-code`);
    return res.data?.data?.telecallerCode || "TC-001";
  },

  async getAll(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
  }): Promise<{ data: Telecaller[]; pagination: any }> {
    const res = await apiClient.get(BASE_URL, { params });
    return res.data?.data || { data: [], pagination: { total: 0, page: 1, pageSize: 20, totalPages: 1 } };
  },

  async getById(id: string): Promise<Telecaller> {
    const res = await apiClient.get(`${BASE_URL}/${id}`);
    return res.data?.data;
  },

  async create(data: TelecallerFormData): Promise<Telecaller> {
    const res = await apiClient.post(BASE_URL, data);
    return res.data?.data;
  },

  async update(id: string, data: Partial<TelecallerFormData>): Promise<Telecaller> {
    const res = await apiClient.put(`${BASE_URL}/${id}`, data);
    return res.data?.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`${BASE_URL}/${id}`);
  },

  async getAllocatedCustomers(id: string, search?: string): Promise<any[]> {
    const res = await apiClient.get(`${BASE_URL}/${id}/allocated-customers`, { params: { search } });
    return res.data?.data || [];
  },

  async getAvailableCustomers(id: string, search?: string): Promise<any[]> {
    const res = await apiClient.get(`${BASE_URL}/${id}/available-customers`, { params: { search } });
    return res.data?.data || [];
  },

  async allocateCustomers(id: string, customerIds: string[]): Promise<any> {
    const res = await apiClient.post(`${BASE_URL}/${id}/allocate-customers`, { customerIds });
    return res.data?.data;
  },

  async removeCustomers(id: string, customerIds: string[]): Promise<any> {
    const res = await apiClient.post(`${BASE_URL}/${id}/remove-customers`, { customerIds });
    return res.data?.data;
  },

  async getMyCustomers(params?: { telecallerId?: string; search?: string }): Promise<TelecallerWorkspaceCustomer[]> {
    const res = await apiClient.get(`${BASE_URL}/my-customers`, { params });
    return res.data?.data || [];
  },

  async getCalls(params?: {
    telecallerId?: string;
    customerId?: string;
    callStatus?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ data: TelecallerCallLog[]; pagination: any }> {
    const res = await apiClient.get(`${BASE_URL}/calls`, { params });
    return res.data?.data || { data: [], pagination: { total: 0, page: 1, pageSize: 20, totalPages: 1 } };
  },

  async getCustomerHistory(
    customerId: string,
    telecallerId?: string
  ): Promise<{ customer: any; calls: TelecallerCallLog[]; followUps: TelecallerFollowUp[] }> {
    const res = await apiClient.get(`${BASE_URL}/customers/${customerId}/history`, {
      params: telecallerId ? { telecallerId } : undefined,
    });
    return res.data?.data;
  },

  async createCall(payload: {
    customerId: string;
    telecallerId?: string;
    calledAt?: string;
    callStatus: string;
    callPurpose: string;
    callOutcome?: string;
    callNotes?: string;
    durationSeconds?: number | null;
    followUpIdToResolve?: string | null;
    scheduleFollowUp?: { scheduledAt: string; notes?: string } | null;
  }): Promise<TelecallerCallLog> {
    const res = await apiClient.post(`${BASE_URL}/calls`, payload);
    return res.data?.data;
  },

  async createBulkCalls(payload: {
    telecallerId?: string;
    callDate: string;
    entries: Array<{
      customerId: string;
      callTime?: string;
      callStatus: string;
      callPurpose: string;
      callOutcome?: string;
      callNotes?: string;
      followUpDate?: string | null;
    }>;
  }): Promise<{ count: number; calls: TelecallerCallLog[] }> {
    const res = await apiClient.post(`${BASE_URL}/calls/bulk`, payload);
    return res.data?.data;
  },

  async updateCall(
    callId: string,
    payload: {
      callStatus?: string;
      callPurpose?: string;
      callOutcome?: string;
      callNotes?: string;
    }
  ): Promise<TelecallerCallLog> {
    const res = await apiClient.put(`${BASE_URL}/calls/${callId}`, payload);
    return res.data?.data;
  },

  async getFollowUps(params?: {
    telecallerId?: string;
    tab?: "pending" | "completed" | "overdue" | "all";
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<TelecallerFollowUp[]> {
    const res = await apiClient.get(`${BASE_URL}/follow-ups`, { params });
    return res.data?.data || [];
  },

  async createFollowUp(payload: {
    customerId: string;
    telecallerId?: string;
    callLogId?: string | null;
    scheduledAt: string;
    notes?: string;
  }): Promise<TelecallerFollowUp> {
    const res = await apiClient.post(`${BASE_URL}/follow-ups`, payload);
    return res.data?.data;
  },

  async completeFollowUp(
    followUpId: string,
    payload?: { resolvedByCallLogId?: string | null; notes?: string }
  ): Promise<TelecallerFollowUp> {
    const res = await apiClient.put(`${BASE_URL}/follow-ups/${followUpId}/complete`, payload || {});
    return res.data?.data;
  },

  async getDashboard(params?: {
    telecallerId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<TelecallerDashboardResponse> {
    const res = await apiClient.get(`${BASE_URL}/dashboard`, { params });
    return res.data?.data;
  },

  async getReports(params?: {
    telecallerId?: string;
    startDate?: string;
    endDate?: string;
    callStatus?: string;
    followUpStatus?: string;
    search?: string;
  }): Promise<TelecallerReportRow[]> {
    const res = await apiClient.get(`${BASE_URL}/reports`, { params });
    return res.data?.data || [];
  },
};

export default telecallerService;
