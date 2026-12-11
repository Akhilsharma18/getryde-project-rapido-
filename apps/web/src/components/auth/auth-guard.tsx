"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/store/auth-store";
import { apiClient } from "@/services/api-client";
import { UserRole } from "@getryde/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ShieldAlert } from "lucide-react";

interface AuthGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ allowedRoles, children }) => {
  const router = useRouter();
  const { user, accessToken, isAuthenticated, hasHydrated, setUser, logout } = useAuthStore();
  const [checkedSession, setCheckedSession] = useState(false);

  useEffect(() => {
    if (!hasHydrated) return;

    if (!isAuthenticated || !user || !accessToken) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    apiClient
      .get("/auth/me")
      .then((res) => {
        if (!cancelled && res.data?.data) {
          setUser(res.data.data);
        }
      })
      .catch((err) => {
        if (!cancelled && (err.response?.status === 401 || err.response?.status === 403)) {
          logout();
          router.replace("/login");
        }
      })
      .finally(() => {
        if (!cancelled) setCheckedSession(true);
      });

    return () => {
      cancelled = true;
    };
  }, [hasHydrated, isAuthenticated, accessToken, router, setUser, logout]);

  if (!hasHydrated || (!isAuthenticated && !checkedSession)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6F7] text-sm font-semibold text-gray-500">
        Verifying your GETRYDE session...
      </div>
    );
  }

  if (!isAuthenticated || !user || !accessToken) {
    return null;
  }

  const isRoleAllowed =
    allowedRoles.includes(user.role) ||
    (user.role === UserRole.SUPER_ADMIN && allowedRoles.includes(UserRole.ADMIN));

  if (!isRoleAllowed) {
    const homeHref =
      user.role === UserRole.DRIVER
        ? "/driver/dashboard"
        : user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN
        ? "/admin/dashboard"
        : "/rider/dashboard";

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6F7] p-4">
        <Card className="max-w-md w-full rounded-3xl p-8 text-center space-y-4 bg-white">
          <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-black text-[#111111]">Role Access Restricted</h2>
          <p className="text-xs text-gray-600 leading-relaxed">
            You are signed in as <strong>{user.name || user.phone}</strong> ({user.role}).
            This portal requires {allowedRoles.join(" or ")} access.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Link href={homeHref}>
              <Button variant="accent" size="md" className="w-full font-bold">
                Go to My {user.role} Dashboard
              </Button>
            </Link>
            <Button
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => {
                logout();
                router.push("/login");
              }}
            >
              Sign Out & Switch Account
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};
