import { create } from "zustand";
import { persist } from "zustand/middleware";
import { UserRole } from "@getryde/shared";

export interface User {
  id: string;
  phone: string;
  name?: string | null;
  email?: string | null;
  role: UserRole;
  avatarUrl?: string | null;
  riderProfile?: {
    id: string;
    preferredVehicle?: string | null;
    totalRides: number;
    totalSpent: number;
    walletBalance: number;
    avgRating: number;
  } | null;
  driverProfile?: {
    id: string;
    status: string;
    availability: string;
    totalRides: number;
    totalEarnings: number;
    avgRating: number;
  } | null;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  hasHydrated: boolean;
  login: (user: User, accessToken: string, refreshToken: string) => void;
  logout: () => void;
  setUser: (user: User) => void;
  setHasHydrated: (hydrated: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      hasHydrated: false,
      login: (user, accessToken, refreshToken) => {
        set({
          user,
          accessToken,
          refreshToken,
          isAuthenticated: true,
        });
      },
      logout: () => {
        const { accessToken, refreshToken } = get();
        if (accessToken && typeof window !== "undefined") {
          const host = window.location.hostname;
          const baseUrl =
            process.env.NEXT_PUBLIC_API_URL ||
            (host !== "localhost" && host !== "127.0.0.1" ? "/api" : "http://localhost:4000/api");
          fetch(`${baseUrl}/auth/logout`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ refreshToken }),
          }).catch(() => {});
        }
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
        });
        if (typeof window !== "undefined") {
          try {
            window.localStorage.removeItem("getryde-auth-storage");
          } catch {}
        }
      },
      setUser: (user) => set({ user }),
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
    }),
    {
      name: "getryde-auth-storage",
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
