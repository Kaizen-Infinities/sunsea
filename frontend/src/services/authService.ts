import apiClient from "../api/apiClient";
import config from "../api/config";
import type { LoginDto } from "../features/auth/types";

export const authService = {
    login: async (credentials: LoginDto) => {
        const response = await apiClient.post(`${config?.auth?.login}`, credentials);
        return response.data;
    },

    getCurrentUser: async () => {
        const response = await apiClient.get(`${config?.auth?.getCurrentUser}`);
        return response.data;
    },

    logout: async () => {
        const response = await apiClient.post(`${config?.auth?.logout}`);
        return response.data;
    },

    getSessions: async () => {
        const response = await apiClient.get(`${config?.auth?.sessions}`);
        return response.data;
    },

    logoutAllSessions: async () => {
        const response = await apiClient.post(`${config?.auth?.logoutAllSessions}`);
        return response.data;
    },

    sendPasswordResetOtp: async (email: string) => {
        const response = await apiClient.post(`${config?.auth?.sendOtp}`, { email });
        return response.data;
    },

    verifyPasswordResetOtp: async (email: string, otp: string) => {
        const response = await apiClient.post(`${config?.auth?.verifyOtp}`, { email, otp });
        return response.data;
    },

    resetPasswordWithOtp: async (payload: { email: string; otp: string; newPassword: string }) => {
        const response = await apiClient.post(`${config?.auth?.resetPasswordOtp}`, payload);
        return response.data;
    },

    forceChangePassword: async (payload: { newPassword: string }, token?: string) => {
        const headers: Record<string, string> = {};
        if (token) {
            headers["Authorization"] = `Bearer ${token}`;
        }
        const response = await apiClient.post(`${config?.auth?.forceChangePassword}`, payload, { headers });
        return response.data;
    },
};

export default authService;
