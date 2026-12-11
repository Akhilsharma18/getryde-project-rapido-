"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuthStore } from "@/store/auth-store";
import { apiClient, getApiErrorMessage } from "@/services/api-client";
import { UserRole } from "@getryde/shared";
import { CheckCircle2, RotateCcw } from "lucide-react";

function VerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phone = searchParams.get("phone") || "";
  const roleParam = (searchParams.get("role") as UserRole) || UserRole.RIDER;

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [countdown, setCountdown] = useState(60);
  const [isLoading, setIsLoading] = useState(false);
  const login = useAuthStore((state) => state.login);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  if (!phone) {
    return (
      <Card className="rounded-3xl border border-gray-200 shadow-xl bg-white p-6 sm:p-8 text-center space-y-4">
        <h2 className="text-xl font-black text-[#111111]">Verification Required</h2>
        <p className="text-xs text-gray-500">
          Please sign in or register your account to continue.
        </p>
        <Link href="/login">
          <Button variant="accent" size="md" className="w-full font-bold">
            Go to Login
          </Button>
        </Link>
      </Card>
    );
  }

  const handleOtpChange = (val: string, index: number) => {
    if (val.length > 1) {
      val = val[val.length - 1];
    }
    const newOtp = [...otp];
    newOtp[index] = val;
    setOtp(newOtp);

    if (val && index < 5) {
      const nextInput = document.getElementById(`otp-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      const prevInput = document.getElementById(`otp-input-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otp.join("");
    if (code.length !== 6) {
      toast.error("Please enter the complete 6-digit OTP code");
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post("/auth/verify-otp", {
        phone: phone.startsWith("+") ? phone : `+91${phone}`,
        code,
        role: roleParam,
      });

      const payload = res.data?.data;
      if (!payload?.user || !payload?.accessToken) {
        throw new Error("Verification failed");
      }

      login(payload.user, payload.accessToken, payload.refreshToken);
      toast.success("Successfully verified and logged in!");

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
      toast.error(getApiErrorMessage(err, "Invalid or expired OTP code"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      await apiClient.post("/auth/send-otp", {
        phone: phone.startsWith("+") ? phone : `+91${phone}`,
        role: roleParam,
      });
      setCountdown(60);
      toast.success("New OTP sent");
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "Failed to resend OTP"));
    }
  };

  return (
    <Card className="rounded-3xl border border-gray-200 shadow-xl bg-white p-6 sm:p-8">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl font-black text-[#111111]">Verify Phone</h2>
        <p className="text-xs text-gray-500">
          Enter the 6-digit code sent to{" "}
          <span className="font-bold text-[#111111]">{phone}</span>
        </p>
      </div>

      <form onSubmit={handleVerify} className="space-y-6">
        <div className="flex justify-between gap-2">
          {otp.map((digit, idx) => (
            <input
              key={idx}
              id={`otp-input-${idx}`}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleOtpChange(e.target.value.replace(/\D/g, ""), idx)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className="w-12 h-14 text-center text-xl font-black rounded-xl border border-gray-200 focus:border-[#111111] focus:ring-2 focus:ring-[#B9F227]/40 outline-none bg-white text-[#111111]"
            />
          ))}
        </div>

        <div className="text-center">
          {countdown > 0 ? (
            <p className="text-xs text-gray-500">
              Resend code in <span className="font-bold text-[#111111]">{countdown}s</span>
            </p>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              className="text-xs font-bold text-[#111111] hover:underline inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Resend OTP
            </button>
          )}
        </div>

        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="w-full font-bold shadow-md"
          isLoading={isLoading}
        >
          Verify & Continue
          <CheckCircle2 className="w-4 h-4 ml-2" />
        </Button>
      </form>
    </Card>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading verification...</div>}>
      <VerifyOtpContent />
    </Suspense>
  );
}
