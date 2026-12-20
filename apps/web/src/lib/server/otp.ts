import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { HttpError } from "./auth";

export type OtpPurpose = "REGISTER" | "RESET_PASSWORD" | "LOGIN";
export type OtpChannel = "sms" | "email" | "preview";

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_PER_HOUR = 6;

const OTP_PEPPER =
  process.env.OTP_SECRET || process.env.JWT_SECRET || "getryde-secret-super-key-2026";

export function otpStorageKey(purpose: OtpPurpose, phone: string): string {
  return purpose === "LOGIN" ? phone : `${purpose}:${phone}`;
}

export function generateOtpCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtpCode(purpose: OtpPurpose, phone: string, code: string): string {
  return crypto
    .createHmac("sha256", OTP_PEPPER)
    .update(`${purpose}:${phone}:${code}`)
    .digest("hex");
}

function hashesMatch(expectedHex: string, candidateHex: string): boolean {
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(candidateHex, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length >= 4) {
    return `${phone.startsWith("+") ? "+" : ""}${digits.slice(0, Math.max(0, digits.length - 10))} ••••••${digits.slice(-4)}`;
  }
  return phone;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.length <= 2 ? local[0] || "*" : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function hasAnyDeliveryProvider(phone: string, email?: string | null): boolean {
  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER
  );
  const hasFast2Sms = Boolean(process.env.FAST2SMS_API_KEY && /^\+91\d{10}$/.test(phone));
  const hasMsg91 = Boolean(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID);
  const hasResend = Boolean(process.env.RESEND_API_KEY && email);
  return hasTwilio || hasFast2Sms || hasMsg91 || hasResend;
}

function getOtpMessage(purpose: OtpPurpose, code: string): { subject: string; text: string } {
  if (purpose === "REGISTER") {
    return {
      subject: "GETRYDE - Verify your new account",
      text: `Your GETRYDE registration OTP is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share this code with anyone.`,
    };
  }
  if (purpose === "RESET_PASSWORD") {
    return {
      subject: "GETRYDE - Reset your password",
      text: `Your GETRYDE password reset OTP is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not request this, ignore this message.`,
    };
  }
  return {
    subject: "GETRYDE - Your login OTP",
    text: `Your GETRYDE login OTP is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share this code with anyone.`,
  };
}

async function deliverOtpExternally(params: {
  phone: string;
  email?: string | null;
  code: string;
  purpose: OtpPurpose;
}): Promise<{ channel: "sms" | "email"; destination: string } | null> {
  const { phone, email, code, purpose } = params;
  const { subject, text } = getOtpMessage(purpose, code);

  // 1. Twilio SMS
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  if (twilioSid && twilioToken && twilioFrom) {
    const body = new URLSearchParams({ To: phone, From: twilioFrom, Body: text });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        signal: AbortSignal.timeout(10000),
        body,
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[otp] Twilio delivery failed:", res.status, errText);
      throw new HttpError(502, "Failed to send OTP SMS. Please check Twilio configuration.");
    }
    return { channel: "sms", destination: maskPhone(phone) };
  }

  // 2. Fast2SMS (India +91 numbers)
  // Supports DLT template (`route: "dlt"` when FAST2SMS_SENDER_ID & FAST2SMS_MESSAGE_ID are set)
  // or Quick SMS (`route: "q"` when no DLT template is configured; legacy `route: "otp"` is discontinued).
  const fast2SmsKey = process.env.FAST2SMS_API_KEY?.trim();
  if (fast2SmsKey && /^\+91\d{10}$/.test(phone)) {
    const tenDigit = phone.slice(3);
    const senderId = process.env.FAST2SMS_SENDER_ID?.trim();
    const messageId = process.env.FAST2SMS_MESSAGE_ID?.trim();

    const payload =
      senderId && messageId
        ? {
            route: "dlt",
            sender_id: senderId,
            message: messageId,
            variables_values: code,
            numbers: tenDigit,
          }
        : {
            route: "q",
            message: text,
            language: "english",
            flash: 0,
            numbers: tenDigit,
          };

    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: fast2SmsKey,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(payload),
    });
    const resData = await res.json().catch(() => null);
    if (!res.ok || resData?.return === false) {
      const detail = Array.isArray(resData?.message)
        ? resData.message.join(" ")
        : typeof resData?.message === "string"
        ? resData.message
        : `HTTP ${res.status}`;
      console.error("[otp] Fast2SMS delivery failed:", res.status, resData);
      throw new HttpError(502, `Fast2SMS error: ${detail}`);
    }
    return { channel: "sms", destination: maskPhone(phone) };
  }

  // 3. MSG91 SMS OTP
  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91TemplateId = process.env.MSG91_TEMPLATE_ID?.trim();
  if (msg91Key && msg91TemplateId) {
    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        authkey: msg91Key,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        template_id: msg91TemplateId,
        mobile: phone.replace(/^\+/, ""),
        otp: code,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[otp] MSG91 delivery failed:", res.status, errText);
      throw new HttpError(502, "Failed to send OTP SMS. Please check MSG91 configuration.");
    }
    return { channel: "sms", destination: maskPhone(phone) };
  }

  // 4. Resend Email OTP
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom = process.env.RESEND_FROM_EMAIL?.trim() || "GETRYDE <onboarding@resend.dev>";
  if (resendKey && email) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #E5E7EB; border-radius: 16px;">
        <h2 style="margin: 0 0 8px; color: #111111;">GETRYDE Verification</h2>
        <p style="margin: 0 0 16px; color: #4B5563; font-size: 14px;">${text}</p>
        <div style="background: #111111; color: #B9F227; font-size: 32px; font-weight: 800; letter-spacing: 8px; text-align: center; padding: 16px; border-radius: 12px;">
          ${code}
        </div>
        <p style="margin: 16px 0 0; color: #6B7280; font-size: 12px;">Expires in ${OTP_EXPIRY_MINUTES} minutes.</p>
      </div>
    `;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from: resendFrom,
        to: [email],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[otp] Resend email delivery failed:", res.status, errText);
      throw new HttpError(502, "Failed to send OTP email. Please check Resend configuration.");
    }
    return { channel: "email", destination: maskEmail(email) };
  }

  return null;
}

export async function issueOtp(
  prisma: PrismaClient,
  params: {
    phone: string;
    purpose: OtpPurpose;
    userId?: string | null;
    email?: string | null;
    isAdmin?: boolean;
  }
): Promise<{
  channel: OtpChannel;
  destination: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  previewOtp?: string;
}> {
  const { phone, purpose, userId = null, email = null, isAdmin = false } = params;
  const key = otpStorageKey(purpose, phone);
  const now = Date.now();

  // Enforce preview policy BEFORE creating OTP rows so misconfigured prod fails fast
  const providerConfigured = hasAnyDeliveryProvider(phone, email);
  if (!providerConfigured) {
    const isProd = process.env.NODE_ENV === "production";
    const previewExplicitlyDisabled = process.env.OTP_PREVIEW_MODE === "false";
    const previewExplicitlyEnabled = process.env.OTP_PREVIEW_MODE === "true";

    const allowPreview =
      !previewExplicitlyDisabled &&
      ((purpose === "REGISTER" && !isAdmin) ||
        (!isAdmin && (!isProd || previewExplicitlyEnabled)));

    if (!allowPreview) {
      throw new HttpError(
        503,
        isAdmin
          ? "Admin password reset requires a real SMS or Email provider (TWILIO, FAST2SMS, MSG91, or RESEND_API_KEY)."
          : "SMS/Email OTP delivery is not configured yet. Add FAST2SMS_API_KEY, TWILIO credentials, MSG91, or RESEND_API_KEY in Vercel Environment Variables — or set OTP_PREVIEW_MODE=true for testing."
      );
    }
  }

  // Cooldown check (45s)
  const cooldownCutoff = new Date(now - OTP_RESEND_COOLDOWN_SECONDS * 1000);
  const recent = await prisma.otpCode.findFirst({
    where: {
      phone: key,
      createdAt: { gt: cooldownCutoff },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    const waitSec = Math.max(
      1,
      Math.ceil((recent.createdAt.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000 - now) / 1000)
    );
    throw new HttpError(429, `Please wait ${waitSec}s before requesting a new OTP.`);
  }

  // Hourly rate limit
  const hourCutoff = new Date(now - 60 * 60 * 1000);
  const hourlyCount = await prisma.otpCode.count({
    where: {
      phone: key,
      createdAt: { gt: hourCutoff },
    },
  });
  if (hourlyCount >= OTP_MAX_PER_HOUR) {
    throw new HttpError(429, "Too many OTP requests for this number. Please try again in an hour.");
  }

  // Expire any previous unused OTPs for this phone + purpose
  await prisma.otpCode.updateMany({
    where: {
      phone: key,
      verifiedAt: null,
      expiresAt: { gt: new Date(now) },
    },
    data: {
      expiresAt: new Date(now - 1000),
    },
  });

  const code = generateOtpCode();
  const codeHash = hashOtpCode(purpose, phone, code);
  const expiresAt = new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000);

  const created = await prisma.otpCode.create({
    data: {
      phone: key,
      code: codeHash,
      userId,
      expiresAt,
    },
  });

  try {
    const delivered = await deliverOtpExternally({ phone, email, code, purpose });
    if (delivered) {
      return {
        channel: delivered.channel,
        destination: delivered.destination,
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      };
    }
  } catch (err) {
    // Roll back the undelivered OTP so the user can retry without hitting cooldown
    await prisma.otpCode.delete({ where: { id: created.id } }).catch(() => {});
    throw err;
  }

  return {
    channel: "preview",
    destination: maskPhone(phone),
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    previewOtp: code,
  };
}

export async function validateOtpWithoutConsuming(
  prisma: PrismaClient,
  params: { phone: string; purpose: OtpPurpose; code: string }
): Promise<{ id: string }> {
  const { phone, purpose, code } = params;
  const trimmedCode = String(code || "").trim();
  if (!/^\d{6}$/.test(trimmedCode)) {
    throw new HttpError(400, "Please enter a valid 6-digit OTP code");
  }

  const key = otpStorageKey(purpose, phone);
  const otpRecord = await prisma.otpCode.findFirst({
    where: {
      phone: key,
      verifiedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!otpRecord) {
    throw new HttpError(400, "OTP expired or not found. Please request a new OTP.");
  }
  if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
    throw new HttpError(429, "Too many incorrect attempts. Please request a new OTP.");
  }

  const expectedHash = hashOtpCode(purpose, phone, trimmedCode);
  if (!hashesMatch(otpRecord.code, expectedHash)) {
    const updated = await prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - updated.attempts);
    throw new HttpError(
      401,
      remaining > 0
        ? `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
        : "Too many incorrect attempts. Please request a new OTP."
    );
  }

  return { id: otpRecord.id };
}
