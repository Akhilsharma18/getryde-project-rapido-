"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowRight, User, Car, AlertCircle, Lock } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";
import { useAuthStore } from "@/store/auth-store";
import { UserRole } from "@getryde/shared";

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);

  const [role, setRole] = useState<UserRole>(UserRole.RIDER);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const cleanedPhone = phone.replace(/\D/g, "");

    if (trimmedName.length < 2) {
      const msg = "Please enter your full name (at least 2 characters)";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (cleanedPhone.length !== 10) {
      const msg = "Please enter a valid 10-digit mobile number";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (password.length < 6) {
      const msg = "Password must be at least 6 characters long";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (password !== confirmPassword) {
      const msg = "Passwords do not match";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post("/auth/register", {
        name: trimmedName,
        email: email.trim() ? email.trim() : undefined,
        phone: `+91${cleanedPhone}`,
        password,
        role,
      });

      const payload = res.data?.data;
      if (!payload?.user || !payload?.accessToken) {
        throw new Error("Invalid registration response from server");
      }

      login(payload.user, payload.accessToken, payload.refreshToken);
      toast.success(`Welcome to GETRYDE, ${payload.user.name}!`);

      if (payload.user.role === UserRole.DRIVER) {
        router.push("/driver/dashboard");
      } else {
        router.push("/rider/dashboard");
      }
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Registration failed");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="rounded-3xl border border-gray-200 shadow-xl bg-white p-6 sm:p-8">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl font-black text-[#111111]">Create Account</h2>
        <p className="text-xs text-gray-500">
          Register as a Rider or Driver with your own private account.
        </p>
      </div>

      {/* Role Picker */}
      <div className="grid grid-cols-2 gap-2 p-1 bg-[#F5F6F7] rounded-xl mb-6">
        <button
          type="button"
          onClick={() => setRole(UserRole.RIDER)}
          className={`flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all ${
            role === UserRole.RIDER
              ? "bg-[#111111] text-white shadow-sm"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <User className="w-4 h-4" />
          I am a Rider
        </button>
        <button
          type="button"
          onClick={() => setRole(UserRole.DRIVER)}
          className={`flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all ${
            role === UserRole.DRIVER
              ? "bg-[#111111] text-white shadow-sm"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Car className="w-4 h-4" />
          I want to Drive
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleRegister} className="space-y-4">
        <Input
          label="Full Name"
          placeholder="Enter your full name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <div>
          <label className="block text-xs font-bold text-gray-700 tracking-wide uppercase mb-1.5">
            Mobile Number
          </label>
          <div className="flex gap-2">
            <span className="inline-flex items-center px-3 rounded-xl border border-gray-200 bg-[#F5F6F7] text-gray-600 text-sm font-semibold">
              +91
            </span>
            <input
              type="tel"
              maxLength={10}
              placeholder="10-digit mobile number"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold tracking-wider text-[#111111] focus:border-[#111111] focus:ring-2 focus:ring-[#B9F227]/40 outline-none"
            />
          </div>
        </div>

        <Input
          label="Email Address (Optional)"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          placeholder="At least 6 characters"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Input
          label="Confirm Password"
          type="password"
          placeholder="Re-enter your password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <div className="pt-2">
          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full font-bold shadow-md"
            isLoading={isLoading}
          >
            Create {role === UserRole.DRIVER ? "Driver" : "Rider"} Account
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </form>

      <div className="mt-6 pt-6 border-t border-gray-100 text-center">
        <p className="text-xs text-gray-500">
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-[#111111] hover:underline">
            Log in here
          </Link>
        </p>
      </div>
    </Card>
  );
}
