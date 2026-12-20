"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { toast } from "sonner";
import { useAuthStore } from "@/store/auth-store";
import { apiClient, getApiErrorMessage } from "@/services/api-client";
import { UserRole } from "@getryde/shared";
import { CheckCircle2, RotateCcw, ShieldCheck } from "lucide-react";

function VerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phone = searchParams.get("phone") || "";
  const roleParam = (searchParams.get("role") as UserRole) || UserRole.RIDER;

  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(45);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const login = useAuthStore((state) => state.login);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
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

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      toast.error("Please enter the complete 6-digit OTP code");
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post("/auth/verify-otp", {
        phone: phone.startsWith("+") ? phone : `+91${phone}`,
        code: otp,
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
      const res = await apiClient.post("/auth/send-otp", {
        phone: phone.startsWith("+") ? phone : `+91${phone}`,
        role: roleParam,
      });
      setPreviewOtp(res.data?.data?.previewOtp || null);
      setCountdown(res.data?.data?.resendAfterSeconds ?? 45);
      setOtp("");
      toast.success(res.data?.message || "New OTP sent");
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

      <form onSubmit={handleVerify} className="space-y-5">
        {previewOtp && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>In-App OTP (Testing Mode)</span>
            </div>
            <div className="flex items-center justify-between bg-white border border-amber-200 rounded-xl px-3 py-2">
              <span className="font-mono text-lg font-black tracking-[0.35em] text-[#111111]">
                {previewOtp}
              </span>
              <button
                type="button"
                onClick={() => setOtp(previewOtp)}
                className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#111111] text-[#B9F227]"
              >
                Fill OTP
              </button>
            </div>
          </div>
        )}

        <OtpInput value={otp} onChange={setOtp} disabled={isLoading} idPrefix="otp-input" />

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
