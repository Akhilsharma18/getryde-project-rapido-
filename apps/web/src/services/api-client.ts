import axios from "axios";
import { useAuthStore } from "@/store/auth-store";

export function resolveApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      return "/api";
    }
  }
  return "http://localhost:4000/api";
}

export const apiClient = axios.create({
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

export function getApiErrorMessage(err: any, fallback = "Something went wrong"): string {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg) && msg.length > 0) return String(msg[0]);
  if (typeof msg === "string" && msg.trim()) return msg;
  if (err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
    return "Cannot connect to GETRYDE backend server. Please ensure the API service is running.";
  }
  return err?.message || fallback;
}

apiClient.interceptors.request.use((config) => {
  config.baseURL = resolveApiBaseUrl();
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isAuthEndpoint =
      originalRequest?.url?.includes("/auth/login") ||
      originalRequest?.url?.includes("/auth/register") ||
      originalRequest?.url?.includes("/auth/refresh");

    if (error.response?.status === 401 && !originalRequest?._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      const refreshToken = useAuthStore.getState().refreshToken;
      if (refreshToken) {
        try {
          const res = await axios.post(`${resolveApiBaseUrl()}/auth/refresh`, {
            refreshToken,
          });
          const { accessToken, refreshToken: newRefresh } = res.data.data;
          useAuthStore.setState({ accessToken, refreshToken: newRefresh });
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return apiClient(originalRequest);
        } catch {
          useAuthStore.getState().logout();
        }
      } else {
        useAuthStore.getState().logout();
      }
    }
    return Promise.reject(error);
  }
);
