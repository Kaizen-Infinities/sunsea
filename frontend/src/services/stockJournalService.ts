import apiClient from "../api/apiClient";
import type { StockJournal } from "../types/stockJournal.types";

const BASE = "/stock-journals";

export const stockJournalService = {
  getNextNumber: async (): Promise<string> => {
    const res = await apiClient.get(`${BASE}/next-number`);
    return res.data?.data?.nextNumber || res.data?.nextNumber || "";
  },

  getAll: async (params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    journalType?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    data: StockJournal[];
    pagination: { total: number; page: number; pageSize: number; totalPages: number };
  }> => {
    const res = await apiClient.get(BASE, { params });
    return res.data?.data || res.data;
  },

  getById: async (id: string): Promise<StockJournal> => {
    const res = await apiClient.get(`${BASE}/${id}`);
    return res.data?.data || res.data;
  },

  create: async (payload: any): Promise<StockJournal> => {
    const res = await apiClient.post(BASE, payload);
    return res.data?.data || res.data;
  },

  update: async (id: string, payload: any): Promise<StockJournal> => {
    const res = await apiClient.put(`${BASE}/${id}`, payload);
    return res.data?.data || res.data;
  },

  post: async (id: string): Promise<StockJournal> => {
    const res = await apiClient.post(`${BASE}/${id}/post`);
    return res.data?.data || res.data;
  },

  cancel: async (id: string): Promise<StockJournal> => {
    const res = await apiClient.post(`${BASE}/${id}/cancel`);
    return res.data?.data || res.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE}/${id}`);
  },
};
