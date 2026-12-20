"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

type ResetStep = "identify" | "verify" | "done";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<ResetStep>("identify");
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [otpMeta, setOtpMeta] = useState<{
    channel: "sms" | "email" | "preview";
    destination: string;
    previewOtp?: string;
  } | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const requestResetOtp = async (trimmedId: string) => {
    const res = await apiClient.post("/auth/forgot-password/send-otp", {
      identifier: trimmedId,
    });
    const data = res.data?.data;
    setOtpMeta({
      channel: data?.channel || "sms",
      destination: data?.destination || trimmedId,
      previewOtp: data?.previewOtp,
    });
    setCountdown(data?.resendAfterSeconds ?? 45);
    setOtpCode("");
    setStep("verify");
    toast.success(res.data?.message || "Password reset OTP generated");
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      const msg = "Please enter your registered mobile number or email";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      await requestResetOtp(trimmedId);
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Failed to send password reset OTP");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await requestResetOtp(identifier.trim());
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Failed to resend OTP");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!/^\d{6}$/.test(otpCode)) {
      const msg = "Please enter the complete 6-digit OTP code";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (newPassword.length < 6) {
      const msg = "New password must be at least 6 characters long";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post("/auth/forgot-password/reset", {
        identifier: identifier.trim(),
        otpCode,
        newPassword,
      });
      toast.success(res.data?.message || "Password reset successfully!");
      setStep("done");
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Failed to reset password");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="rounded-3xl border border-gray-200 shadow-xl bg-white p-6 sm:p-8">
      <div className="text-center space-y-2 mb-6">
        <div className="mx-auto w-11 h-11 rounded-2xl bg-[#111111] text-[#B9F227] flex items-center justify-center mb-2">
          {step === "done" ? (
            <CheckCircle2 className="w-6 h-6" />
          ) : (
            <KeyRound className="w-5 h-5" />
          )}
        </div>
        <h2 className="text-2xl font-black text-[#111111]">
          {step === "identify"
            ? "Forgot Password"
            : step === "verify"
            ? "Reset Your Password"
            : "Password Updated"}
        </h2>
        <p className="text-xs text-gray-500">
          {step === "identify"
            ? "Enter your registered mobile number or email to receive a 6-digit OTP."
            : step === "verify"
            ? `Enter the 6-digit OTP for ${otpMeta?.destination || identifier} and choose a new password.`
            : "Your password has been updated and old sessions have been signed out."}
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {step === "identify" && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <Input
            label="Registered Mobile Number or Email"
            placeholder="10-digit phone or you@example.com"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />

          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full font-bold shadow-md"
            isLoading={isLoading}
          >
            Send Reset OTP
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </form>
      )}

      {step === "verify" && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          {otpMeta?.channel === "preview" && otpMeta.previewOtp ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>In-App Reset OTP (Testing Mode)</span>
              </div>
              <div className="flex items-center justify-between bg-white border border-amber-200 rounded-xl px-3 py-2">
                <span className="font-mono text-lg font-black tracking-[0.35em] text-[#111111]">
                  {otpMeta.previewOtp}
                </span>
                <button
                  type="button"
                  onClick={() => setOtpCode(otpMeta.previewOtp || "")}
                  className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#111111] text-[#B9F227]"
                >
                  Fill OTP
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>
                If an account exists for <strong>{otpMeta?.destination}</strong>, a 6-digit OTP has
                been sent via {otpMeta?.channel === "email" ? "email" : "SMS"}.
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-700 tracking-wide uppercase">
              6-Digit Reset OTP
            </label>
            <OtpInput value={otpCode} onChange={setOtpCode} disabled={isLoading} idPrefix="reset-otp" />
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setStep("identify");
                setErrorMsg(null);
              }}
              className="text-gray-600 hover:text-[#111111] font-semibold inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Change account
            </button>

            {countdown > 0 ? (
              <span className="text-gray-500">
                Resend in <strong className="text-[#111111]">{countdown}s</strong>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={isLoading}
                className="font-bold text-[#111111] hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Resend OTP
              </button>
            )}
          </div>

          <Input
            label="New Password"
            type="password"
            placeholder="At least 6 characters"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />

          <Input
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter your new password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <Button
            type="submit"
            variant="accent"
            size="lg"
            className="w-full font-bold shadow-md"
            isLoading={isLoading}
          >
            Verify OTP & Reset Password
            <CheckCircle2 className="w-4 h-4 ml-2" />
          </Button>
        </form>
      )}

      {step === "done" && (
        <Link href="/login" className="block">
          <Button variant="accent" size="lg" className="w-full font-bold shadow-md">
            Sign In with New Password
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </Link>
      )}

      {step !== "done" && (
        <div className="mt-6 pt-6 border-t border-gray-100 text-center">
          <p className="text-xs text-gray-500">
            Remembered your password?{" "}
            <Link href="/login" className="font-bold text-[#111111] hover:underline">
              Back to Sign In
            </Link>
          </p>
        </div>
      )}
    </Card>
  );
}
