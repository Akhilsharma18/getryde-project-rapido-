"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import {
  ArrowLeft,
  ArrowRight,
  User,
  Car,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";
import { useAuthStore } from "@/store/auth-store";
import { UserRole } from "@getryde/shared";

type RegisterStep = "details" | "otp";

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);

  const [step, setStep] = useState<RegisterStep>("details");
  const [role, setRole] = useState<UserRole>(UserRole.RIDER);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [otpCode, setOtpCode] = useState("");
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

  const validateDetails = (): { trimmedName: string; cleanedPhone: string; cleanEmail?: string } | null => {
    const trimmedName = name.trim();
    const cleanedPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim() ? email.trim().toLowerCase() : undefined;

    if (trimmedName.length < 2) {
      const msg = "Please enter your full name (at least 2 characters)";
      setErrorMsg(msg);
      toast.error(msg);
      return null;
    }

    if (cleanedPhone.length !== 10) {
      const msg = "Please enter a valid 10-digit mobile number";
      setErrorMsg(msg);
      toast.error(msg);
      return null;
    }

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = "Please enter a valid email address";
      setErrorMsg(msg);
      toast.error(msg);
      return null;
    }

    if (password.length < 6) {
      const msg = "Password must be at least 6 characters long";
      setErrorMsg(msg);
      toast.error(msg);
      return null;
    }

    if (password !== confirmPassword) {
      const msg = "Passwords do not match";
      setErrorMsg(msg);
      toast.error(msg);
      return null;
    }

    return { trimmedName, cleanedPhone, cleanEmail };
  };

  const requestRegistrationOtp = async (cleanedPhone: string, cleanEmail?: string) => {
    const res = await apiClient.post("/auth/register/send-otp", {
      phone: `+91${cleanedPhone}`,
      email: cleanEmail,
      role,
    });
    const data = res.data?.data;
    setOtpMeta({
      channel: data?.channel || "preview",
      destination: data?.destination || `+91${cleanedPhone}`,
      previewOtp: data?.previewOtp,
    });
    setCountdown(data?.resendAfterSeconds ?? 45);
    setOtpCode("");
    setStep("otp");
    toast.success(res.data?.message || "OTP generated successfully");
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = validateDetails();
    if (!valid) return;

    setIsLoading(true);
    try {
      await requestRegistrationOtp(valid.cleanedPhone, valid.cleanEmail);
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Failed to generate OTP");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    setErrorMsg(null);
    const cleanedPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim() ? email.trim().toLowerCase() : undefined;

    setIsLoading(true);
    try {
      await requestRegistrationOtp(cleanedPhone, cleanEmail);
    } catch (err: any) {
      const msg = getApiErrorMessage(err, "Failed to resend OTP");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = validateDetails();
    if (!valid) return;

    if (!/^\d{6}$/.test(otpCode)) {
      const msg = "Please enter the complete 6-digit OTP code";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post("/auth/register", {
        name: valid.trimmedName,
        email: valid.cleanEmail,
        phone: `+91${valid.cleanedPhone}`,
        password,
        role,
        otpCode,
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
      const msg = getApiErrorMessage(err, "Verification or registration failed");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="rounded-3xl border border-gray-200 shadow-xl bg-white p-6 sm:p-8">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl font-black text-[#111111]">
          {step === "details" ? "Create Account" : "Verify Your OTP"}
        </h2>
        <p className="text-xs text-gray-500">
          {step === "details"
            ? "Register as a Rider or Driver with OTP verification."
            : `Enter the 6-digit code for ${otpMeta?.destination || `+91${phone}`}`}
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {step === "details" ? (
        <>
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

          <form onSubmit={handleSendOtp} className="space-y-4">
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
                Send OTP & Continue
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </form>
        </>
      ) : (
        <form onSubmit={handleVerifyAndRegister} className="space-y-5">
          {otpMeta?.channel === "preview" && otpMeta.previewOtp ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>In-App OTP (Testing Mode — SMS/Email not configured)</span>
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
                Verification code sent via {otpMeta?.channel === "email" ? "email" : "SMS"} to{" "}
                <strong>{otpMeta?.destination}</strong>. Expires in 5 minutes.
              </span>
            </div>
          )}

          <OtpInput value={otpCode} onChange={setOtpCode} disabled={isLoading} idPrefix="reg-otp" />

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setStep("details");
                setErrorMsg(null);
              }}
              className="text-gray-600 hover:text-[#111111] font-semibold inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Edit details
            </button>

            {countdown > 0 ? (
              <span className="text-gray-500">
                Resend in <strong className="text-[#111111]">{countdown}s</strong>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={isLoading}
                className="font-bold text-[#111111] hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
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
            Verify OTP & Create {role === UserRole.DRIVER ? "Driver" : "Rider"} Account
            <CheckCircle2 className="w-4 h-4 ml-2" />
          </Button>
        </form>
      )}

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
