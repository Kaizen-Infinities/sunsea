import apiClient from "../api/apiClient";
import config from "../api/config";

export const productCapacityHistoryService = {
  fetchByProduct: async (productId: number): Promise<any[]> => {
    const response = await apiClient.get(`${config.productCapacityHistory.base}/product/${productId}`);
    const list = response.data?.data ?? response.data;
    return Array.isArray(list) ? list : [];
  },

  fetchByProductAndMachine: async (productId: number, machineId: string): Promise<any> => {
    const response = await apiClient.get(
      `${config.productCapacityHistory.base}/product/${productId}/machine/${machineId}`
    );
    return response.data?.data ?? response.data;
  },

  manualChange: async (data: {
    productId: number;
    date: string;
    shift: string;
    machine: string;
    operators?: string;
    newCapacity: number;
  }): Promise<any> => {
    const response = await apiClient.post(`${config.productCapacityHistory.base}/manual`, data);
    return response.data?.data || response.data;
  },

  update: async (id: number | string, data: {
    productionDate?: string;
    shiftId?: string;
    machineId?: string;
    operators?: string;
    newCapacity?: number;
  }): Promise<any> => {
    const response = await apiClient.put(`${config.productCapacityHistory.base}/${id}`, data);
    return response.data?.data || response.data;
  },

  delete: async (id: number | string): Promise<any> => {
    const response = await apiClient.delete(`${config.productCapacityHistory.base}/${id}`);
    return response.data?.data || response.data;
  },
};
