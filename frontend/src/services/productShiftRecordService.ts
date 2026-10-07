import apiClient from "../api/apiClient";
import config from "../api/config";

export const productShiftRecordService = {
  fetchByProduct: async (productId: number): Promise<any> => {
    const response = await apiClient.get(`${config.productShiftRecord.base}/product/${productId}`);
    return response.data;
  },

  create: async (data: any): Promise<any> => {
    const response = await apiClient.post(config.productShiftRecord.base, data);
    return response.data;
  },

  fetchLeaderboard: async (params?: { date?: string; startDate?: string; endDate?: string } | string): Promise<any> => {
    let queryParams: any = {};
    if (typeof params === "string") {
      queryParams = { date: params };
    } else if (params) {
      queryParams = params;
    }
    const response = await apiClient.get(`${config.productShiftRecord.base}/leaderboard`, { params: queryParams });
    return response.data?.data || response.data;
  },

  resetLeaderboardCounts: async (): Promise<any> => {
    const response = await apiClient.post(`${config.productShiftRecord.base}/leaderboard/reset`);
    return response.data?.data || response.data;
  },
};
