"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowRight, Car, User, Shield, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";
import { useAuthStore } from "@/store/auth-store";
import { UserRole } from "@getryde/shared";

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>(UserRole.RIDER);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      const msg = "Please enter your registered mobile number or email";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (!password) {
      const msg = "Please enter your password";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post("/auth/login", {
        identifier: trimmedId,
        password,
        role,
      });

      const payload = res.data?.data;
      if (!payload?.user || !payload?.accessToken) {
        throw new Error("Invalid login response from server");
      }

      login(payload.user, payload.accessToken, payload.refreshToken);
      toast.success(`Signed in as ${payload.user.name || payload.user.phone}`);

      if (payload.user.role === UserRole.DRIVER) {
        router.push("/driver/dashboard");
      } else if (
        payload.user.role === UserRole.ADMIN ||
        payload.user.role === UserRole.SUPER_ADMIN
      ) {
        router.push("/admin/dashboard");
      } else {
        router.push("/rider/dashboard");
      }
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Login failed. Check your credentials.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="rounded-3xl border border-gray-200 shadow-xl bg-white p-6 sm:p-8">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl font-black text-[#111111]">Welcome Back</h2>
        <p className="text-xs text-gray-500">
          Sign in with your registered mobile number or email and password.
        </p>
      </div>

      {/* Role Toggle Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F5F6F7] rounded-xl mb-6">
        <button
          type="button"
          onClick={() => setRole(UserRole.RIDER)}
          className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
            role === UserRole.RIDER
              ? "bg-[#111111] text-white shadow-sm"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Rider
        </button>
        <button
          type="button"
          onClick={() => setRole(UserRole.DRIVER)}
          className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
            role === UserRole.DRIVER
              ? "bg-[#111111] text-white shadow-sm"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Car className="w-3.5 h-3.5" />
          Driver
        </button>
        <button
          type="button"
          onClick={() => setRole(UserRole.ADMIN)}
          className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
            role === UserRole.ADMIN
              ? "bg-[#111111] text-white shadow-sm"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Admin
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4">
        <Input
          label="Mobile Number or Email"
          placeholder="10-digit phone or you@example.com"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-gray-700 tracking-wide uppercase">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-bold text-[#111111] hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <Input
            type="password"
            placeholder="Enter your password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="w-full font-bold shadow-md"
          isLoading={isLoading}
        >
          Sign In
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </form>

      <div className="mt-6 pt-6 border-t border-gray-100 text-center">
        <p className="text-xs text-gray-500">
          New to GETRYDE?{" "}
          <Link href="/register" className="font-bold text-[#111111] hover:underline">
            Create an Account
          </Link>
        </p>
      </div>
    </Card>
  );
}
