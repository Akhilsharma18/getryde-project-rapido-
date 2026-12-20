import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { getPrisma } from "@/lib/server/prisma";
import {
  HttpError,
  jsonError,
  normalizePhone,
  requireAuth,
  sanitizeUser,
  signTokenPair,
  verifyToken,
} from "@/lib/server/auth";
import {
  hasAnyDeliveryProvider,
  issueOtp,
  validateOtpWithoutConsuming,
} from "@/lib/server/otp";
import {
  DriverAvailability,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  PoolingStatus,
  RideStatus,
  ScheduledRideStatus,
  UserRole,
  UserStatus,
  VehicleCategory,
} from "@getryde/shared";

const VALID_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ["OFFER_PENDING", "DRIVER_ASSIGNED", "CANCELLED", "EXPIRED"],
  OFFER_PENDING: ["DRIVER_ASSIGNED", "CANCELLED", "EXPIRED"],
  DRIVER_ASSIGNED: ["DRIVER_ARRIVING", "CANCELLED"],
  DRIVER_ARRIVING: ["DRIVER_ARRIVED", "CANCELLED"],
  DRIVER_ARRIVED: ["TRIP_STARTED", "CANCELLED"],
  TRIP_STARTED: ["TRIP_COMPLETED", "CANCELLED"],
  TRIP_COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
};

function calcDistanceKm(lat1 = 12.9716, lon1 = 77.5946, lat2 = 12.9352, lon2 = 77.6245): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = parseFloat((R * c).toFixed(2));
  return d > 0.5 ? d : 4.5;
}

async function calcFare(category: VehicleCategory, distanceKm: number, isPooling: boolean) {
  const prisma = getPrisma();
  const rule = await prisma.pricingRule.findUnique({ where: { vehicleCategory: category } });
  const defaults =
    category === VehicleCategory.BIKE
      ? { baseFare: 30, perKmRate: 9, minimumFare: 40 }
      : category === VehicleCategory.CAR
      ? { baseFare: 80, perKmRate: 22, minimumFare: 120 }
      : { baseFare: 40, perKmRate: 15, minimumFare: 60 };
  const active = rule || defaults;
  let total = Math.max(active.minimumFare, active.baseFare + distanceKm * active.perKmRate);
  if (isPooling) total *= 0.7;
  return Math.round(total);
}

async function readJson(req: NextRequest): Promise<any> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

async function handleRequest(req: NextRequest, context: { params: Promise<{ route: string[] }> }) {
  try {
    const { route } = await context.params;
    const path = route.join("/");
    const method = req.method.toUpperCase();
    const prisma = getPrisma();

    // ==================== AUTH ====================
    if (method === "POST" && path === "auth/register/send-otp") {
      const body = await readJson(req);
      const role = body.role as UserRole;
      if (role !== UserRole.RIDER && role !== UserRole.DRIVER) {
        throw new HttpError(403, "Self-registration is only available for Rider and Driver accounts");
      }

      const phone = normalizePhone(body.phone);
      const email = body.email ? String(body.email).trim().toLowerCase() : null;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, "Please enter a valid email address");
      }

      if (await prisma.user.findUnique({ where: { phone } })) {
        throw new HttpError(409, "An account with this mobile number already exists");
      }
      if (email && (await prisma.user.findUnique({ where: { email } }))) {
        throw new HttpError(409, "An account with this email address already exists");
      }

      const result = await issueOtp(prisma, {
        phone,
        purpose: "REGISTER",
        email,
        isAdmin: false,
      });

      const message =
        result.channel === "email"
          ? `OTP sent to ${result.destination}`
          : result.channel === "sms"
          ? `OTP sent via SMS to ${result.destination}`
          : "OTP generated (SMS/Email gateway not configured yet — use the preview code below)";

      return NextResponse.json({
        success: true,
        message,
        data: { phone, ...result },
      });
    }

    if (method === "POST" && path === "auth/register") {
      const body = await readJson(req);
      const name = String(body.name || "").trim();
      const password = String(body.password || "");
      const role = body.role as UserRole;
      const otpCode = String(body.otpCode || "").trim();

      if (role !== UserRole.RIDER && role !== UserRole.DRIVER) {
        throw new HttpError(403, "Self-registration is only available for Rider and Driver accounts");
      }
      if (name.length < 2) {
        throw new HttpError(400, "Name must be at least 2 characters");
      }
      if (password.length < 6) {
        throw new HttpError(400, "Password must be at least 6 characters");
      }
      if (!otpCode) {
        throw new HttpError(400, "Please request and enter the 6-digit OTP to create your account");
      }

      const phone = normalizePhone(body.phone);
      const email = body.email ? String(body.email).trim().toLowerCase() : null;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, "Please enter a valid email address");
      }

      if (await prisma.user.findUnique({ where: { phone } })) {
        throw new HttpError(409, "An account with this mobile number already exists");
      }
      if (email && (await prisma.user.findUnique({ where: { email } }))) {
        throw new HttpError(409, "An account with this email address already exists");
      }

      const otpRecord = await validateOtpWithoutConsuming(prisma, {
        phone,
        purpose: "REGISTER",
        code: otpCode,
      });

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.$transaction(async (tx) => {
        const consumed = await tx.otpCode.updateMany({
          where: { id: otpRecord.id, verifiedAt: null },
          data: { verifiedAt: new Date() },
        });
        if (consumed.count !== 1) {
          throw new HttpError(400, "OTP has already been used. Please request a new OTP.");
        }

        const created = await tx.user.create({
          data: {
            phone,
            email,
            name,
            passwordHash,
            role,
            isVerified: true,
            lastLoginAt: new Date(),
            riderProfile:
              role === UserRole.RIDER
                ? { create: { totalRides: 0, totalSpent: 0, walletBalance: 0, avgRating: 0 } }
                : undefined,
            driverProfile:
              role === UserRole.DRIVER
                ? { create: { totalRides: 0, totalEarnings: 0, avgRating: 0 } }
                : undefined,
          },
          include: { riderProfile: true, driverProfile: true },
        });

        await tx.otpCode.update({
          where: { id: otpRecord.id },
          data: { userId: created.id },
        });

        return created;
      });

      const tokens = signTokenPair(user);
      await prisma.refreshToken.create({
        data: {
          token: tokens.refreshToken,
          userId: user.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      return NextResponse.json({ success: true, data: { user: sanitizeUser(user), ...tokens } }, { status: 201 });
    }

    if (method === "POST" && path === "auth/forgot-password/send-otp") {
      const body = await readJson(req);
      const rawIdentifier = String(body.identifier || "").trim();
      if (!rawIdentifier) {
        throw new HttpError(400, "Please enter your registered mobile number or email");
      }

      const isEmail = rawIdentifier.includes("@");
      const where = isEmail
        ? { email: rawIdentifier.toLowerCase() }
        : { phone: normalizePhone(rawIdentifier) };

      const user = await prisma.user.findUnique({ where });
      if (!user) {
        const isProd = process.env.NODE_ENV === "production";
        const previewEnabled = !isProd || process.env.OTP_PREVIEW_MODE === "true";
        const maybeHasProvider = isEmail
          ? Boolean(process.env.RESEND_API_KEY) || hasAnyDeliveryProvider("+910000000000", null)
          : hasAnyDeliveryProvider(where.phone as string, process.env.RESEND_API_KEY ? "x@x.com" : null);
        if (maybeHasProvider) {
          return NextResponse.json({
            success: true,
            message: "If an account exists for that contact, a password reset OTP has been sent.",
            data: {
              channel: isEmail ? "email" : "sms",
              destination: rawIdentifier,
              expiresInSeconds: 300,
              resendAfterSeconds: 45,
            },
          });
        }
        if (!previewEnabled) {
          throw new HttpError(
            503,
            "SMS/Email OTP delivery is not configured yet. Add FAST2SMS_API_KEY, TWILIO credentials, MSG91, or RESEND_API_KEY in Vercel Environment Variables — or set OTP_PREVIEW_MODE=true for testing."
          );
        }
        throw new HttpError(404, "No registered account found for this mobile number or email");
      }

      if (user.status !== "ACTIVE") {
        throw new HttpError(403, `Your account is ${user.status.toLowerCase()}`);
      }

      const isAdmin =
        user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN;
      const result = await issueOtp(prisma, {
        phone: user.phone,
        purpose: "RESET_PASSWORD",
        userId: user.id,
        email: user.email,
        isAdmin,
      });

      const message =
        result.channel === "email"
          ? `Password reset OTP sent to ${result.destination}`
          : result.channel === "sms"
          ? `Password reset OTP sent via SMS to ${result.destination}`
          : "Reset OTP generated (testing mode — use the preview code below)";

      return NextResponse.json({
        success: true,
        message,
        data: result,
      });
    }

    if (method === "POST" && path === "auth/forgot-password/reset") {
      const body = await readJson(req);
      const rawIdentifier = String(body.identifier || "").trim();
      const otpCode = String(body.otpCode || "").trim();
      const newPassword = String(body.newPassword || "");

      if (!rawIdentifier) {
        throw new HttpError(400, "Please enter your registered mobile number or email");
      }
      if (!otpCode) {
        throw new HttpError(400, "Please enter the 6-digit reset OTP");
      }
      if (newPassword.length < 6) {
        throw new HttpError(400, "New password must be at least 6 characters");
      }

      const where = rawIdentifier.includes("@")
        ? { email: rawIdentifier.toLowerCase() }
        : { phone: normalizePhone(rawIdentifier) };

      const user = await prisma.user.findUnique({ where });
      if (!user) {
        throw new HttpError(400, "Invalid or expired OTP code");
      }
      if (user.status !== "ACTIVE") {
        throw new HttpError(403, `Your account is ${user.status.toLowerCase()}`);
      }

      const otpRecord = await validateOtpWithoutConsuming(prisma, {
        phone: user.phone,
        purpose: "RESET_PASSWORD",
        code: otpCode,
      });

      const passwordHash = await bcrypt.hash(newPassword, 10);
      await prisma.$transaction(async (tx) => {
        const consumed = await tx.otpCode.updateMany({
          where: { id: otpRecord.id, verifiedAt: null },
          data: { verifiedAt: new Date() },
        });
        if (consumed.count !== 1) {
          throw new HttpError(400, "OTP has already been used. Please request a new OTP.");
        }

        await tx.user.update({
          where: { id: user.id },
          data: { passwordHash },
        });

        await tx.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      });

      return NextResponse.json({
        success: true,
        message: "Password reset successfully. Please sign in with your new password.",
      });
    }

    if (method === "POST" && path === "auth/send-otp") {
      const body = await readJson(req);
      const phone = normalizePhone(body.phone);
      const user = await prisma.user.findUnique({ where: { phone } });
      if (!user) {
        throw new HttpError(404, "No registered account found for this mobile number. Please register first.");
      }
      if (user.status !== "ACTIVE") {
        throw new HttpError(403, `Your account is ${user.status.toLowerCase()}`);
      }

      const isAdmin =
        user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN;
      const result = await issueOtp(prisma, {
        phone,
        purpose: "LOGIN",
        userId: user.id,
        email: user.email,
        isAdmin,
      });

      return NextResponse.json({
        success: true,
        message:
          result.channel === "preview"
            ? "Login OTP generated (testing mode)"
            : `OTP sent to ${result.destination}`,
        data: result,
      });
    }

    if (method === "POST" && path === "auth/verify-otp") {
      const body = await readJson(req);
      const phone = normalizePhone(body.phone);
      const code = String(body.code || body.otpCode || "").trim();
      const role = body.role as UserRole | undefined;

      const user = await prisma.user.findUnique({
        where: { phone },
        include: { riderProfile: true, driverProfile: true },
      });
      if (!user) {
        throw new HttpError(401, "Account not found");
      }
      if (user.status !== "ACTIVE") {
        throw new HttpError(403, `Your account is ${user.status.toLowerCase()}`);
      }
      if (role) {
        const matches =
          role === user.role || (role === UserRole.ADMIN && user.role === UserRole.SUPER_ADMIN);
        if (!matches) {
          throw new HttpError(
            403,
            `This account is registered as ${user.role}. Please select the ${user.role} login option.`
          );
        }
      }

      const otpRecord = await validateOtpWithoutConsuming(prisma, {
        phone,
        purpose: "LOGIN",
        code,
      });

      const updated = await prisma.$transaction(async (tx) => {
        const consumed = await tx.otpCode.updateMany({
          where: { id: otpRecord.id, verifiedAt: null },
          data: { verifiedAt: new Date() },
        });
        if (consumed.count !== 1) {
          throw new HttpError(400, "OTP has already been used. Please request a new OTP.");
        }
        return tx.user.update({
          where: { id: user.id },
          data: { isVerified: true, lastLoginAt: new Date() },
          include: { riderProfile: true, driverProfile: true },
        });
      });

      const tokens = signTokenPair(updated);
      await prisma.refreshToken.create({
        data: {
          token: tokens.refreshToken,
          userId: updated.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      return NextResponse.json({ success: true, data: { user: sanitizeUser(updated), ...tokens } });
    }

    if (method === "POST" && path === "auth/login") {
      const body = await readJson(req);
      const rawIdentifier = String(body.identifier || "").trim();
      const password = String(body.password || "");
      const role = body.role as UserRole | undefined;

      if (!rawIdentifier || !password) {
        throw new HttpError(400, "Identifier and password are required");
      }

      const where = rawIdentifier.includes("@")
        ? { email: rawIdentifier.toLowerCase() }
        : { phone: normalizePhone(rawIdentifier) };

      const user = await prisma.user.findUnique({
        where,
        include: { riderProfile: true, driverProfile: true },
      });

      if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
        throw new HttpError(401, "Invalid mobile number/email or password");
      }
      if (user.status !== "ACTIVE") {
        throw new HttpError(403, `Your account is ${user.status.toLowerCase()}`);
      }
      if (role) {
        const matches =
          role === user.role || (role === UserRole.ADMIN && user.role === UserRole.SUPER_ADMIN);
        if (!matches) {
          throw new HttpError(
            403,
            `This account is registered as ${user.role}. Please select the ${user.role} login option.`
          );
        }
      }

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
        include: { riderProfile: true, driverProfile: true },
      });

      const tokens = signTokenPair(updated);
      await prisma.refreshToken.create({
        data: {
          token: tokens.refreshToken,
          userId: updated.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      return NextResponse.json({ success: true, data: { user: sanitizeUser(updated), ...tokens } });
    }

    if (method === "POST" && path === "auth/logout") {
      const authUser = await requireAuth(req);
      const body = await readJson(req);
      if (body.refreshToken) {
        await prisma.refreshToken.updateMany({
          where: { token: body.refreshToken, userId: authUser.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      } else {
        await prisma.refreshToken.updateMany({
          where: { userId: authUser.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return NextResponse.json({ success: true, message: "Logged out cleanly" });
    }

    if (method === "POST" && path === "auth/refresh") {
      const body = await readJson(req);
      const refreshToken = String(body.refreshToken || "");
      if (!refreshToken) throw new HttpError(401, "Refresh token is required");

      const decoded = verifyToken(refreshToken);
      const stored = await prisma.refreshToken.findUnique({
        where: { token: refreshToken },
        include: { user: true },
      });
      if (!stored || stored.revokedAt || stored.expiresAt < new Date() || stored.userId !== decoded.sub) {
        throw new HttpError(401, "Refresh token has been revoked or expired");
      }

      await prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });

      const tokens = signTokenPair(stored.user);
      await prisma.refreshToken.create({
        data: {
          token: tokens.refreshToken,
          userId: stored.user.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      return NextResponse.json({ success: true, data: tokens });
    }

    if (method === "GET" && path === "auth/me") {
      const authUser = await requireAuth(req);
      const user = await prisma.user.findUnique({
        where: { id: authUser.id },
        include: {
          riderProfile: true,
          driverProfile: { include: { vehicles: true, documents: true } },
        },
      });
      return NextResponse.json({ success: true, data: sanitizeUser(user) });
    }

    if (method === "PATCH" && path === "auth/me") {
      const authUser = await requireAuth(req);
      const body = await readJson(req);
      const email =
        body.email !== undefined
          ? String(body.email).trim()
            ? String(body.email).trim().toLowerCase()
            : null
          : undefined;
      if (email) {
        const dup = await prisma.user.findFirst({ where: { email, NOT: { id: authUser.id } } });
        if (dup) throw new HttpError(409, "Email address already in use");
      }
      const existing = await prisma.user.findUnique({
        where: { id: authUser.id },
        include: { riderProfile: true },
      });
      const updated = await prisma.user.update({
        where: { id: authUser.id },
        data: {
          name: body.name !== undefined ? String(body.name).trim() : undefined,
          email,
          riderProfile:
            body.preferredVehicle && existing?.riderProfile
              ? { update: { preferredVehicle: body.preferredVehicle } }
              : undefined,
        },
        include: { riderProfile: true, driverProfile: true },
      });
      return NextResponse.json({ success: true, data: sanitizeUser(updated) });
    }

    // ==================== PUBLIC RIDE META ====================
    if (method === "GET" && path === "rides/nearby-drivers") {
      const category = req.nextUrl.searchParams.get("category") as VehicleCategory | null;
      const drivers = await prisma.driverProfile.findMany({
        where: {
          availability: DriverAvailability.ONLINE,
          vehicles: category ? { some: { category, isActive: true } } : { some: { isActive: true } },
        },
        select: {
          id: true,
          currentLatitude: true,
          currentLongitude: true,
          avgRating: true,
          vehicles: { where: { isActive: true }, select: { category: true, make: true, model: true } },
        },
      });
      return NextResponse.json({ success: true, data: { count: drivers.length, drivers } });
    }

    if (method === "GET" && path === "rides/estimate") {
      const distanceKm = calcDistanceKm();
      const durationMins = Math.max(8, Math.round(distanceKm * 3.5));
      const [BIKE, AUTO, CAR] = await Promise.all([
        calcFare(VehicleCategory.BIKE, distanceKm, false),
        calcFare(VehicleCategory.AUTO, distanceKm, false),
        calcFare(VehicleCategory.CAR, distanceKm, false),
      ]);
      return NextResponse.json({
        success: true,
        data: { distanceKm, durationMins, estimates: { BIKE, AUTO, CAR } },
      });
    }

    // ==================== RIDER PORTAL ====================
    if (path.startsWith("rider/")) {
      const authUser = await requireAuth(req, [UserRole.RIDER, UserRole.ADMIN]);
      let profile = await prisma.riderProfile.findUnique({ where: { userId: authUser.id } });
      if (!profile) {
        profile = await prisma.riderProfile.create({ data: { userId: authUser.id } });
      }

      if (method === "GET" && path === "rider/dashboard") {
        const [
          completedRidesCount,
          totalBookingsCount,
          activeRide,
          recentRides,
          savedLocations,
          safetyContactsCount,
          notifications,
          unreadNotificationsCount,
          poolingEntries,
        ] = await Promise.all([
          prisma.ride.count({ where: { riderId: authUser.id, status: RideStatus.TRIP_COMPLETED } }),
          prisma.ride.count({ where: { riderId: authUser.id } }),
          prisma.ride.findFirst({
            where: {
              riderId: authUser.id,
              status: {
                in: [
                  RideStatus.REQUESTED,
                  RideStatus.OFFER_PENDING,
                  RideStatus.DRIVER_ASSIGNED,
                  RideStatus.DRIVER_ARRIVING,
                  RideStatus.DRIVER_ARRIVED,
                  RideStatus.TRIP_STARTED,
                ],
              },
            },
            include: { driver: { select: { id: true, name: true, phone: true } }, vehicle: true },
            orderBy: { createdAt: "desc" },
          }),
          prisma.ride.findMany({
            where: { riderId: authUser.id },
            include: { driver: { select: { id: true, name: true } }, vehicle: true },
            orderBy: { createdAt: "desc" },
            take: 5,
          }),
          prisma.savedLocation.findMany({ where: { userId: authUser.id }, orderBy: { createdAt: "desc" } }),
          prisma.emergencyContact.count({ where: { userId: authUser.id } }),
          prisma.notification.findMany({ where: { userId: authUser.id }, orderBy: { createdAt: "desc" }, take: 10 }),
          prisma.notification.count({ where: { userId: authUser.id, isRead: false } }),
          prisma.poolingPassenger.findMany({
            where: { riderProfileId: profile.id },
            select: { estimatedSavings: true },
          }),
        ]);

        const poolingSavings = Math.round(
          poolingEntries.reduce((s, e) => s + (e.estimatedSavings || 0), 0)
        );

        return NextResponse.json({
          success: true,
          data: {
            stats: {
              totalTripsTaken: completedRidesCount,
              totalBookingsCount,
              avgRating: profile.avgRating || 0,
              poolingSavings,
              pooledTripsCount: poolingEntries.length,
              walletBalance: profile.walletBalance || 0,
              safetyContactsCount,
              unreadNotificationsCount,
            },
            activeRide,
            recentRides,
            savedLocations,
            notifications,
          },
        });
      }

      if (method === "GET" && path === "rider/rides") {
        const status = req.nextUrl.searchParams.get("status");
        const search = req.nextUrl.searchParams.get("search")?.trim();
        const where: any = { riderId: authUser.id };
        if (status && status !== "ALL") where.status = status;
        if (search) {
          where.OR = [
            { id: { contains: search, mode: "insensitive" } },
            { pickupAddress: { contains: search, mode: "insensitive" } },
            { dropoffAddress: { contains: search, mode: "insensitive" } },
          ];
        }
        const rides = await prisma.ride.findMany({
          where,
          include: {
            driver: { select: { id: true, name: true, phone: true } },
            vehicle: true,
            payments: true,
            ratings: { where: { raterId: authUser.id } },
          },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: rides });
      }

      if (method === "GET" && path === "rider/saved-locations") {
        const locations = await prisma.savedLocation.findMany({
          where: { userId: authUser.id },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: locations });
      }

      if (method === "POST" && path === "rider/saved-locations") {
        const body = await readJson(req);
        if (!body.label?.trim() || !body.address?.trim()) {
          throw new HttpError(400, "Label and address are required");
        }
        const created = await prisma.savedLocation.create({
          data: {
            userId: authUser.id,
            label: body.label.trim(),
            address: body.address.trim(),
            latitude: body.latitude ?? 12.9716,
            longitude: body.longitude ?? 77.5946,
          },
        });
        return NextResponse.json({ success: true, data: created }, { status: 201 });
      }

      if (method === "DELETE" && path.startsWith("rider/saved-locations/")) {
        const id = path.split("/")[2];
        const existing = await prisma.savedLocation.findUnique({ where: { id } });
        if (!existing) throw new HttpError(404, "Saved location not found");
        if (existing.userId !== authUser.id) throw new HttpError(403, "Forbidden");
        await prisma.savedLocation.delete({ where: { id } });
        return NextResponse.json({ success: true });
      }

      if (method === "GET" && path === "rider/emergency-contacts") {
        const contacts = await prisma.emergencyContact.findMany({
          where: { userId: authUser.id },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: contacts });
      }

      if (method === "POST" && path === "rider/emergency-contacts") {
        const body = await readJson(req);
        if (!body.name?.trim() || !body.phone?.trim()) {
          throw new HttpError(400, "Name and phone are required");
        }
        const created = await prisma.emergencyContact.create({
          data: {
            userId: authUser.id,
            name: body.name.trim(),
            phone: body.phone.trim(),
            relation: body.relation?.trim() || null,
          },
        });
        return NextResponse.json({ success: true, data: created }, { status: 201 });
      }

      if (method === "DELETE" && path.startsWith("rider/emergency-contacts/")) {
        const id = path.split("/")[2];
        const existing = await prisma.emergencyContact.findUnique({ where: { id } });
        if (!existing) throw new HttpError(404, "Contact not found");
        if (existing.userId !== authUser.id) throw new HttpError(403, "Forbidden");
        await prisma.emergencyContact.delete({ where: { id } });
        return NextResponse.json({ success: true });
      }

      if (method === "GET" && path === "rider/scheduled") {
        const list = await prisma.scheduledRide.findMany({
          where: { userId: authUser.id, status: { not: ScheduledRideStatus.CANCELLED } },
          orderBy: { scheduledAt: "asc" },
        });
        return NextResponse.json({ success: true, data: list });
      }

      if (method === "POST" && path === "rider/scheduled") {
        const body = await readJson(req);
        const d = new Date(body.scheduledAt);
        if (Number.isNaN(d.getTime())) throw new HttpError(400, "Invalid scheduled date/time");
        const estimatedFare = await calcFare(body.vehicleCategory || VehicleCategory.CAR, 8, false);
        const created = await prisma.scheduledRide.create({
          data: {
            userId: authUser.id,
            vehicleCategory: body.vehicleCategory || VehicleCategory.CAR,
            pickupAddress: String(body.pickupAddress || "").trim(),
            pickupLatitude: 12.9716,
            pickupLongitude: 77.5946,
            dropoffAddress: String(body.dropoffAddress || "").trim(),
            dropoffLatitude: 12.9352,
            dropoffLongitude: 77.6245,
            scheduledAt: d,
            estimatedFare,
          },
        });
        return NextResponse.json({ success: true, data: created }, { status: 201 });
      }

      if (method === "DELETE" && path.startsWith("rider/scheduled/")) {
        const id = path.split("/")[2];
        const existing = await prisma.scheduledRide.findUnique({ where: { id } });
        if (!existing) throw new HttpError(404, "Scheduled ride not found");
        if (existing.userId !== authUser.id) throw new HttpError(403, "Forbidden");
        const updated = await prisma.scheduledRide.update({
          where: { id },
          data: { status: ScheduledRideStatus.CANCELLED },
        });
        return NextResponse.json({ success: true, data: updated });
      }

      if (method === "GET" && path === "rider/payments") {
        const payments = await prisma.payment.findMany({
          where: { userId: authUser.id },
          include: {
            ride: { select: { id: true, pickupAddress: true, dropoffAddress: true, vehicleCategory: true } },
            refunds: true,
          },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({
          success: true,
          data: { walletBalance: profile.walletBalance || 0, payments },
        });
      }

      if (method === "POST" && path === "rider/wallet/topup") {
        const body = await readJson(req);
        const amount = Number(body.amount);
        if (!amount || amount < 10) throw new HttpError(400, "Minimum top-up is ₹10");
        const [updatedProfile, payment] = await prisma.$transaction([
          prisma.riderProfile.update({
            where: { id: profile.id },
            data: { walletBalance: { increment: amount } },
          }),
          prisma.payment.create({
            data: {
              userId: authUser.id,
              amount,
              currency: "INR",
              method: PaymentMethod.WALLET,
              status: PaymentStatus.CAPTURED,
              paidAt: new Date(),
              metadata: { type: "WALLET_TOPUP", description: "GETRYDE Wallet Top-up" },
            },
          }),
        ]);
        return NextResponse.json({
          success: true,
          data: { walletBalance: updatedProfile.walletBalance, payment },
        });
      }

      if (method === "PATCH" && path === "rider/notifications/read-all") {
        await prisma.notification.updateMany({
          where: { userId: authUser.id, isRead: false },
          data: { isRead: true, readAt: new Date() },
        });
        return NextResponse.json({ success: true });
      }
    }

    // ==================== DRIVER PORTAL ====================
    if (path.startsWith("driver/")) {
      const authUser = await requireAuth(req, [UserRole.DRIVER, UserRole.ADMIN]);
      let profile = await prisma.driverProfile.findUnique({
        where: { userId: authUser.id },
        include: { vehicles: true, documents: true },
      });
      if (!profile) {
        profile = await prisma.driverProfile.create({
          data: { userId: authUser.id },
          include: { vehicles: true, documents: true },
        });
      }
      const activeVehicle = profile.vehicles.find((v) => v.isActive) || profile.vehicles[0] || null;

      if (method === "GET" && path === "driver/dashboard") {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfWeek = new Date(startOfToday);
        startOfWeek.setDate(startOfWeek.getDate() - 6);

        const [
          todayRows,
          weekRows,
          availRows,
          completedCount,
          ratingsCount,
          recentTrips,
          notifications,
          incomingRequests,
        ] = await Promise.all([
          prisma.earning.findMany({ where: { driverProfileId: profile.id, date: { gte: startOfToday } } }),
          prisma.earning.findMany({ where: { driverProfileId: profile.id, date: { gte: startOfWeek } } }),
          prisma.earning.findMany({ where: { driverProfileId: profile.id, payoutStatus: "AVAILABLE" } }),
          prisma.ride.count({ where: { driverId: authUser.id, status: RideStatus.TRIP_COMPLETED } }),
          prisma.rating.count({ where: { ratedId: authUser.id } }),
          prisma.ride.findMany({
            where: { driverId: authUser.id, status: RideStatus.TRIP_COMPLETED },
            include: { rider: { select: { id: true, name: true } } },
            orderBy: { completedAt: "desc" },
            take: 5,
          }),
          prisma.notification.findMany({ where: { userId: authUser.id }, orderBy: { createdAt: "desc" }, take: 10 }),
          profile.availability === DriverAvailability.ONLINE
            ? prisma.ride.findMany({
                where: {
                  status: { in: [RideStatus.REQUESTED, RideStatus.OFFER_PENDING] },
                  driverId: null,
                  riderId: { not: authUser.id },
                  ...(activeVehicle ? { vehicleCategory: activeVehicle.category } : {}),
                },
                include: { rider: { select: { id: true, name: true } } },
                orderBy: { createdAt: "desc" },
                take: 10,
              })
            : Promise.resolve([]),
        ]);

        const sum = (rows: { netAmount: number }[]) =>
          Number(rows.reduce((a, b) => a + b.netAmount, 0).toFixed(2));

        return NextResponse.json({
          success: true,
          data: {
            profile: {
              id: profile.id,
              status: profile.status,
              availability: profile.availability,
              totalRides: completedCount,
              totalEarnings: profile.totalEarnings || 0,
              avgRating: profile.avgRating || 0,
              ratingsCount,
            },
            activeVehicle,
            documentsCount: profile.documents.length,
            metrics: {
              todayNetEarnings: sum(todayRows),
              todayTripsCount: todayRows.length,
              weeklyNetEarnings: sum(weekRows),
              availableForPayout: sum(availRows),
              commissionPercent: 15,
            },
            incomingRequests,
            recentTrips,
            notifications,
          },
        });
      }

      if (method === "PATCH" && path === "driver/availability") {
        const body = await readJson(req);
        if (body.availability === DriverAvailability.ONLINE && profile.vehicles.length === 0) {
          throw new HttpError(400, "Please register your vehicle in My Vehicle before going online.");
        }
        const updated = await prisma.driverProfile.update({
          where: { id: profile.id },
          data: { availability: body.availability, lastLocationAt: new Date() },
        });
        return NextResponse.json({ success: true, data: updated });
      }

      if (method === "GET" && path === "driver/requests") {
        const requests = await prisma.ride.findMany({
          where: {
            status: { in: [RideStatus.REQUESTED, RideStatus.OFFER_PENDING] },
            driverId: null,
            riderId: { not: authUser.id },
            ...(activeVehicle ? { vehicleCategory: activeVehicle.category } : {}),
          },
          include: { rider: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({
          success: true,
          data: { availability: profile.availability, hasVehicle: profile.vehicles.length > 0, requests },
        });
      }

      if (method === "GET" && path === "driver/active-ride") {
        const ride = await prisma.ride.findFirst({
          where: {
            driverId: authUser.id,
            status: {
              in: [
                RideStatus.DRIVER_ASSIGNED,
                RideStatus.DRIVER_ARRIVING,
                RideStatus.DRIVER_ARRIVED,
                RideStatus.TRIP_STARTED,
              ],
            },
          },
          include: {
            rider: { select: { id: true, name: true, phone: true } },
            vehicle: true,
            messages: {
              include: { sender: { select: { id: true, name: true, role: true } } },
              orderBy: { createdAt: "asc" },
            },
          },
          orderBy: { updatedAt: "desc" },
        });
        return NextResponse.json({ success: true, data: ride });
      }

      if (method === "GET" && path === "driver/earnings") {
        const [earnings, payouts] = await Promise.all([
          prisma.earning.findMany({ where: { driverProfileId: profile.id }, orderBy: { date: "desc" } }),
          prisma.driverPayout.findMany({ where: { driverProfileId: profile.id }, orderBy: { settledAt: "desc" } }),
        ]);
        const sumField = (rows: any[], k: string) =>
          Number(rows.reduce((a, r) => a + (r[k] || 0), 0).toFixed(2));
        const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const today = new Date();
        const weeklySeries = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
          const next = new Date(d);
          next.setDate(next.getDate() + 1);
          const dayRows = earnings.filter((e) => e.date >= d && e.date < next);
          weeklySeries.push({
            day: dayNames[d.getDay()],
            gross: sumField(dayRows, "amount"),
            net: sumField(dayRows, "netAmount"),
            trips: dayRows.length,
          });
        }
        return NextResponse.json({
          success: true,
          data: {
            summary: {
              availableForSettlement: sumField(
                earnings.filter((e) => e.payoutStatus === "AVAILABLE"),
                "netAmount"
              ),
              grossTotal: sumField(earnings, "amount"),
              platformFeeTotal: sumField(earnings, "platformFee"),
              netTotal: sumField(earnings, "netAmount"),
              tripsCount: earnings.length,
            },
            weeklySeries,
            payouts,
            earnings,
          },
        });
      }

      if (method === "POST" && path === "driver/payouts") {
        const body = await readJson(req);
        const available = await prisma.earning.findMany({
          where: { driverProfileId: profile.id, payoutStatus: "AVAILABLE" },
        });
        const totalNet = Number(available.reduce((a, e) => a + e.netAmount, 0).toFixed(2));
        if (totalNet <= 0) throw new HttpError(400, "No earnings available for payout yet");

        const payout = await prisma.$transaction(async (tx) => {
          const created = await tx.driverPayout.create({
            data: {
              driverProfileId: profile.id,
              amount: totalNet,
              accountLabel: body.accountLabel || "Primary Bank / UPI",
              status: "SETTLED",
            },
          });
          await tx.earning.updateMany({
            where: { id: { in: available.map((a) => a.id) } },
            data: { payoutStatus: "SETTLED", payoutId: created.id },
          });
          return created;
        });
        return NextResponse.json({ success: true, data: payout }, { status: 201 });
      }

      if (method === "GET" && path === "driver/history") {
        const trips = await prisma.ride.findMany({
          where: {
            driverId: authUser.id,
            status: { in: [RideStatus.TRIP_COMPLETED, RideStatus.CANCELLED] },
          },
          include: { rider: { select: { id: true, name: true } }, ratings: true },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: trips });
      }

      if (method === "GET" && path === "driver/vehicle") {
        return NextResponse.json({ success: true, data: activeVehicle });
      }

      if (method === "POST" && path === "driver/vehicle") {
        const body = await readJson(req);
        const plate = String(body.plateNumber || "").trim().toUpperCase();
        if (!plate || !body.make || !body.model || !body.color || !body.year) {
          throw new HttpError(400, "All vehicle details are required");
        }
        const conflict = await prisma.vehicle.findUnique({ where: { plateNumber: plate } });
        if (conflict && conflict.driverProfileId !== profile.id) {
          throw new HttpError(409, "Registration plate is already registered");
        }
        const existing = profile.vehicles[0];
        const category = body.category as VehicleCategory;
        const seatingCapacity =
          category === VehicleCategory.BIKE ? 1 : category === VehicleCategory.AUTO ? 3 : 4;
        const vehicle = existing
          ? await prisma.vehicle.update({
              where: { id: existing.id },
              data: {
                category,
                make: body.make.trim(),
                model: body.model.trim(),
                year: Number(body.year),
                color: body.color.trim(),
                plateNumber: plate,
                seatingCapacity,
                isActive: true,
              },
            })
          : await prisma.vehicle.create({
              data: {
                driverProfileId: profile.id,
                category,
                make: body.make.trim(),
                model: body.model.trim(),
                year: Number(body.year),
                color: body.color.trim(),
                plateNumber: plate,
                seatingCapacity,
                isActive: true,
                status: "APPROVED",
              },
            });
        return NextResponse.json({ success: true, data: vehicle }, { status: 201 });
      }

      if (method === "GET" && path === "driver/documents") {
        return NextResponse.json({ success: true, data: profile.documents });
      }

      if (method === "POST" && path === "driver/documents") {
        const body = await readJson(req);
        if (!body.type || !body.fileName) throw new HttpError(400, "Document type and fileName required");
        const doc = await prisma.driverDocument.create({
          data: {
            driverProfileId: profile.id,
            type: body.type,
            fileName: String(body.fileName).trim(),
            fileUrl: `/uploads/kyc/${String(body.fileName).trim()}`,
            status: "PENDING",
          },
        });
        return NextResponse.json({ success: true, data: doc }, { status: 201 });
      }
    }

    // ==================== RIDES LIFECYCLE ====================
    if (method === "POST" && path === "rides") {
      const authUser = await requireAuth(req, [UserRole.RIDER, UserRole.ADMIN]);
      const body = await readJson(req);
      if (!body.pickupAddress?.trim() || !body.dropoffAddress?.trim()) {
        throw new HttpError(400, "Pickup and destination addresses are required");
      }
      const distanceKm = calcDistanceKm(
        body.pickupLatitude,
        body.pickupLongitude,
        body.dropoffLatitude,
        body.dropoffLongitude
      );
      const baseFare = await calcFare(body.vehicleCategory || VehicleCategory.AUTO, distanceKm, !!body.isPooling);
      const finalFare = body.proposedFare ? Number(body.proposedFare) : baseFare;
      const platformFee = Number((finalFare * 0.15).toFixed(2));
      const driverEarning = Number((finalFare - platformFee).toFixed(2));
      const startOtp = Math.floor(1000 + Math.random() * 9000).toString();

      const ride = await prisma.ride.create({
        data: {
          riderId: authUser.id,
          vehicleCategory: body.vehicleCategory || VehicleCategory.AUTO,
          status: body.proposedFare ? RideStatus.OFFER_PENDING : RideStatus.REQUESTED,
          pickupAddress: body.pickupAddress.trim(),
          pickupLatitude: body.pickupLatitude ?? 12.9716,
          pickupLongitude: body.pickupLongitude ?? 77.5946,
          dropoffAddress: body.dropoffAddress.trim(),
          dropoffLatitude: body.dropoffLatitude ?? 12.9352,
          dropoffLongitude: body.dropoffLongitude ?? 77.6245,
          estimatedDistance: distanceKm,
          estimatedDuration: Math.max(8, Math.round(distanceKm * 3.5)),
          baseFare,
          suggestedFare: baseFare,
          finalFare,
          platformFee,
          driverEarning,
          isPooling: !!body.isPooling,
          isNegotiated: !!body.proposedFare,
          startOtp,
        },
        include: { rider: { select: { id: true, name: true, phone: true } } },
      });

      await prisma.notification.create({
        data: {
          userId: authUser.id,
          type: NotificationType.RIDE_UPDATE,
          title: "Ride Requested",
          message: `Request created: ${ride.pickupAddress} → ${ride.dropoffAddress}.`,
        },
      });

      return NextResponse.json({ success: true, data: ride }, { status: 201 });
    }

    if (path.startsWith("rides/")) {
      const parts = path.split("/");
      const rideId = parts[1];
      const sub = parts[2];

      if (method === "GET" && parts.length === 2) {
        const authUser = await requireAuth(req);
        const ride = await prisma.ride.findUnique({
          where: { id: rideId },
          include: {
            rider: { select: { id: true, name: true, phone: true } },
            driver: {
              select: {
                id: true,
                name: true,
                phone: true,
                driverProfile: { select: { avgRating: true, totalRides: true } },
              },
            },
            vehicle: true,
            messages: {
              include: { sender: { select: { id: true, name: true, role: true } } },
              orderBy: { createdAt: "asc" },
            },
          },
        });
        if (!ride) throw new HttpError(404, "Ride not found");
        const isAdmin = authUser.role === UserRole.ADMIN || authUser.role === UserRole.SUPER_ADMIN;
        const isParticipant = ride.riderId === authUser.id || ride.driverId === authUser.id;
        const isOpenDriver =
          authUser.role === UserRole.DRIVER &&
          !ride.driverId &&
          (ride.status === RideStatus.REQUESTED || ride.status === RideStatus.OFFER_PENDING);
        if (!isAdmin && !isParticipant && !isOpenDriver) {
          throw new HttpError(403, "You are not authorized to access this ride");
        }
        return NextResponse.json({
          success: true,
          data: ride.riderId === authUser.id || isAdmin ? ride : { ...ride, startOtp: undefined },
        });
      }

      if (method === "POST" && sub === "accept") {
        const authUser = await requireAuth(req, [UserRole.DRIVER, UserRole.ADMIN]);
        const ride = await prisma.ride.findUnique({ where: { id: rideId } });
        if (!ride) throw new HttpError(404, "Ride not found");
        if (ride.riderId === authUser.id) throw new HttpError(400, "Cannot accept your own ride");
        if (ride.driverId || (ride.status !== "REQUESTED" && ride.status !== "OFFER_PENDING")) {
          throw new HttpError(400, "Ride is no longer available");
        }
        const dp = await prisma.driverProfile.findUnique({
          where: { userId: authUser.id },
          include: { vehicles: true },
        });
        const veh = dp?.vehicles.find((v) => v.isActive) || dp?.vehicles[0];
        if (!dp || !veh) throw new HttpError(400, "Register your vehicle first");

        const updated = await prisma.ride.update({
          where: { id: rideId },
          data: {
            driverId: authUser.id,
            vehicleId: veh.id,
            status: RideStatus.DRIVER_ASSIGNED,
            assignedAt: new Date(),
          },
        });
        return NextResponse.json({ success: true, data: updated }, { status: 201 });
      }

      if (method === "PATCH" && sub === "status") {
        const authUser = await requireAuth(req);
        const body = await readJson(req);
        const ride = await prisma.ride.findUnique({
          where: { id: rideId },
          include: { driver: { include: { driverProfile: true } } },
        });
        if (!ride) throw new HttpError(404, "Ride not found");
        const isAdmin = authUser.role === UserRole.ADMIN || authUser.role === UserRole.SUPER_ADMIN;
        if (!isAdmin && ride.riderId !== authUser.id && ride.driverId !== authUser.id) {
          throw new HttpError(403, "Not authorized to modify this ride");
        }
        if (!(VALID_TRANSITIONS[ride.status] || []).includes(body.status)) {
          throw new HttpError(400, `Invalid transition from ${ride.status} to ${body.status}`);
        }
        if (body.status === RideStatus.TRIP_STARTED && ride.startOtp && !isAdmin) {
          if (String(body.otp || "").trim() !== ride.startOtp) {
            throw new HttpError(400, "Incorrect 4-digit ride start OTP");
          }
        }
        const updated = await prisma.ride.update({
          where: { id: rideId },
          data: {
            status: body.status,
            ...(body.status === RideStatus.TRIP_COMPLETED ? { completedAt: new Date() } : {}),
          },
        });
        if (body.status === RideStatus.TRIP_COMPLETED && ride.driver?.driverProfile) {
          const fare = ride.finalFare || ride.suggestedFare || 0;
          const fee = ride.platformFee ?? Number((fare * 0.15).toFixed(2));
          const net = ride.driverEarning ?? Number((fare - fee).toFixed(2));
          await prisma.earning.create({
            data: {
              driverProfileId: ride.driver.driverProfile.id,
              rideId: ride.id,
              amount: fare,
              platformFee: fee,
              netAmount: net,
              payoutStatus: "AVAILABLE",
              description: `${ride.pickupAddress} → ${ride.dropoffAddress}`,
            },
          });
          await prisma.driverProfile.update({
            where: { id: ride.driver.driverProfile.id },
            data: {
              totalRides: { increment: 1 },
              totalEarnings: { increment: net },
              availability: DriverAvailability.ONLINE,
            },
          });
          await prisma.riderProfile.updateMany({
            where: { userId: ride.riderId },
            data: { totalRides: { increment: 1 }, totalSpent: { increment: fare } },
          });
        }
        return NextResponse.json({ success: true, data: updated });
      }

      if (method === "POST" && sub === "rate") {
        const authUser = await requireAuth(req, [UserRole.RIDER, UserRole.ADMIN]);
        const body = await readJson(req);
        const ride = await prisma.ride.findUnique({ where: { id: rideId } });
        if (!ride) throw new HttpError(404, "Ride not found");
        if (ride.riderId !== authUser.id) throw new HttpError(403, "Forbidden");
        if (!ride.driverId) throw new HttpError(400, "No driver assigned");
        await prisma.rating.upsert({
          where: { rideId_raterId: { rideId, raterId: authUser.id } },
          update: { score: Number(body.score) },
          create: { rideId, raterId: authUser.id, ratedId: ride.driverId, score: Number(body.score) },
        });
        return NextResponse.json({ success: true, message: "Rating submitted" }, { status: 201 });
      }

      if (sub === "messages") {
        const authUser = await requireAuth(req);
        const ride = await prisma.ride.findUnique({ where: { id: rideId } });
        if (!ride) throw new HttpError(404, "Ride not found");
        if (ride.riderId !== authUser.id && ride.driverId !== authUser.id) {
          throw new HttpError(403, "Forbidden");
        }
        if (method === "GET") {
          const messages = await prisma.rideMessage.findMany({
            where: { rideId },
            include: { sender: { select: { id: true, name: true, role: true } } },
            orderBy: { createdAt: "asc" },
          });
          return NextResponse.json({ success: true, data: messages });
        }
        if (method === "POST") {
          const body = await readJson(req);
          const msg = await prisma.rideMessage.create({
            data: { rideId, senderId: authUser.id, content: String(body.content || "").trim() },
            include: { sender: { select: { id: true, name: true, role: true } } },
          });
          return NextResponse.json({ success: true, data: msg }, { status: 201 });
        }
      }
    }

    // ==================== POOLING ====================
    if (path.startsWith("pooling")) {
      const authUser = await requireAuth(req, [UserRole.RIDER, UserRole.ADMIN]);
      if (method === "GET" && path === "pooling/search") {
        const groups = await prisma.poolingGroup.findMany({
          where: { status: PoolingStatus.OPEN },
          include: { ride: true },
          orderBy: { createdAt: "desc" },
        });
        const data = groups
          .filter((g) => g.currentPassengers < g.maxPassengers)
          .map((g) => {
            const solo = g.ride.baseFare || 150;
            const share = Math.round(solo * 0.7);
            return {
              poolingGroupId: g.id,
              rideId: g.rideId,
              corridorName: `${g.ride.pickupAddress} → ${g.ride.dropoffAddress}`,
              vehicleCategory: g.ride.vehicleCategory,
              currentPassengers: g.currentPassengers,
              maxCapacity: g.maxPassengers,
              seatsLeft: g.maxPassengers - g.currentPassengers,
              estimatedDetourMinutes: 8,
              standardSoloFare: solo,
              pooledFareShare: share,
              savings: Math.max(0, solo - share),
            };
          });
        return NextResponse.json({ success: true, data });
      }
      if (method === "POST" && path === "pooling/create") {
        const body = await readJson(req);
        if (!body.pickupAddress?.trim() || !body.dropoffAddress?.trim()) {
          throw new HttpError(400, "Pickup and destination required");
        }
        let rp = await prisma.riderProfile.findUnique({ where: { userId: authUser.id } });
        if (!rp) rp = await prisma.riderProfile.create({ data: { userId: authUser.id } });
        const cat = (body.vehicleCategory as VehicleCategory) || VehicleCategory.CAR;
        const base = cat === VehicleCategory.AUTO ? 120 : 210;
        const pooled = Math.round(base * 0.7);
        const group = await prisma.$transaction(async (tx) => {
          const ride = await tx.ride.create({
            data: {
              riderId: authUser.id,
              vehicleCategory: cat,
              status: RideStatus.REQUESTED,
              pickupAddress: body.pickupAddress.trim(),
              pickupLatitude: 12.9716,
              pickupLongitude: 77.5946,
              dropoffAddress: body.dropoffAddress.trim(),
              dropoffLatitude: 12.9352,
              dropoffLongitude: 77.6245,
              baseFare: base,
              suggestedFare: base,
              finalFare: pooled,
              isPooling: true,
            },
          });
          return tx.poolingGroup.create({
            data: {
              rideId: ride.id,
              status: PoolingStatus.OPEN,
              maxPassengers: cat === VehicleCategory.AUTO ? 2 : 3,
              currentPassengers: 1,
              totalFare: pooled,
              passengers: {
                create: {
                  riderProfileId: rp.id,
                  pickupAddress: body.pickupAddress.trim(),
                  pickupLatitude: 12.9716,
                  pickupLongitude: 77.5946,
                  dropoffAddress: body.dropoffAddress.trim(),
                  dropoffLatitude: 12.9352,
                  dropoffLongitude: 77.6245,
                  fareShare: pooled,
                  estimatedSavings: base - pooled,
                  order: 1,
                },
              },
            },
          });
        });
        return NextResponse.json({ success: true, data: group }, { status: 201 });
      }
      if (method === "POST" && path.endsWith("/join")) {
        const id = path.split("/")[1];
        const group = await prisma.poolingGroup.findUnique({
          where: { id },
          include: { ride: true, passengers: true },
        });
        if (!group) throw new HttpError(404, "Pool not found");
        if (group.currentPassengers >= group.maxPassengers) throw new HttpError(400, "Pool is full");
        let rp = await prisma.riderProfile.findUnique({ where: { userId: authUser.id } });
        if (!rp) rp = await prisma.riderProfile.create({ data: { userId: authUser.id } });
        if (group.passengers.some((p) => p.riderProfileId === rp.id)) {
          throw new HttpError(400, "Already joined this pool");
        }
        const solo = group.ride.baseFare || 150;
        const share = Math.round(solo * 0.7);
        const nextCount = group.currentPassengers + 1;
        await prisma.$transaction([
          prisma.poolingPassenger.create({
            data: {
              poolingGroupId: group.id,
              riderProfileId: rp.id,
              pickupAddress: group.ride.pickupAddress,
              pickupLatitude: group.ride.pickupLatitude,
              pickupLongitude: group.ride.pickupLongitude,
              dropoffAddress: group.ride.dropoffAddress,
              dropoffLatitude: group.ride.dropoffLatitude,
              dropoffLongitude: group.ride.dropoffLongitude,
              fareShare: share,
              estimatedSavings: solo - share,
              order: nextCount,
            },
          }),
          prisma.poolingGroup.update({
            where: { id: group.id },
            data: {
              currentPassengers: nextCount,
              status: nextCount >= group.maxPassengers ? PoolingStatus.FULL : PoolingStatus.OPEN,
            },
          }),
        ]);
        return NextResponse.json({ success: true, message: "Joined pooling group" });
      }
    }

    // ==================== PAYMENTS ====================
    if (path.startsWith("payments/")) {
      const authUser = await requireAuth(req);
      const body = await readJson(req);
      if (method === "POST" && path === "payments/create-order") {
        const ride = await prisma.ride.findUnique({ where: { id: body.rideId } });
        if (!ride) throw new HttpError(404, "Ride not found");
        if (ride.riderId !== authUser.id) throw new HttpError(403, "Forbidden");
        const amount = Number(body.amount);
        if (body.method === PaymentMethod.WALLET) {
          const rp = await prisma.riderProfile.findUnique({ where: { userId: authUser.id } });
          if (!rp || rp.walletBalance < amount) throw new HttpError(400, "Insufficient wallet balance");
          const [, payment] = await prisma.$transaction([
            prisma.riderProfile.update({
              where: { id: rp.id },
              data: { walletBalance: { decrement: amount } },
            }),
            prisma.payment.create({
              data: {
                rideId: ride.id,
                userId: authUser.id,
                amount,
                currency: "INR",
                method: PaymentMethod.WALLET,
                status: PaymentStatus.CAPTURED,
                paidAt: new Date(),
              },
            }),
          ]);
          return NextResponse.json({ success: true, data: payment }, { status: 201 });
        }
        const orderId = "order_" + crypto.randomBytes(6).toString("hex");
        const payment = await prisma.payment.create({
          data: {
            rideId: ride.id,
            userId: authUser.id,
            amount,
            currency: "INR",
            method: body.method || PaymentMethod.ONLINE,
            status: body.method === PaymentMethod.CASH ? PaymentStatus.CAPTURED : PaymentStatus.CREATED,
            razorpayOrderId: body.method === PaymentMethod.CASH ? null : orderId,
            paidAt: body.method === PaymentMethod.CASH ? new Date() : null,
          },
        });
        return NextResponse.json({ success: true, data: { ...payment, orderId } }, { status: 201 });
      }
      if (method === "POST" && path === "payments/verify") {
        const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: body.orderId } });
        if (!payment) throw new HttpError(404, "Order not found");
        if (payment.userId !== authUser.id) throw new HttpError(403, "Forbidden");
        const updated = await prisma.payment.update({
          where: { id: payment.id },
          data: { razorpayPaymentId: body.paymentId, status: PaymentStatus.CAPTURED, paidAt: new Date() },
        });
        return NextResponse.json({ success: true, data: updated });
      }
      if (method === "POST" && path === "payments/refund") {
        if (authUser.role !== UserRole.ADMIN && authUser.role !== UserRole.SUPER_ADMIN) {
          throw new HttpError(403, "Admin access required");
        }
        const p = await prisma.payment.findUnique({ where: { id: body.paymentId } });
        if (!p) throw new HttpError(404, "Payment not found");
        const [refund] = await prisma.$transaction([
          prisma.refund.create({
            data: {
              paymentId: p.id,
              amount: Number(body.amount || p.amount),
              reason: body.reason || "Admin refund",
              status: "PROCESSED",
              processedAt: new Date(),
            },
          }),
          prisma.payment.update({ where: { id: p.id }, data: { status: PaymentStatus.REFUNDED } }),
        ]);
        return NextResponse.json({ success: true, data: refund });
      }
    }

    // ==================== ASSISTANT ====================
    if (path.startsWith("assistant/")) {
      const authUser = await requireAuth(req);
      if (method === "GET" && path === "assistant/history") {
        const messages = await prisma.assistantMessage.findMany({
          where: { userId: authUser.id },
          orderBy: { createdAt: "asc" },
          take: 50,
        });
        return NextResponse.json({ success: true, data: messages });
      }
      if (method === "DELETE" && path === "assistant/history") {
        await prisma.assistantMessage.deleteMany({ where: { userId: authUser.id } });
        return NextResponse.json({ success: true });
      }
      if (method === "POST" && path === "assistant/chat") {
        const body = await readJson(req);
        const q = String(body.query || "").trim();
        if (!q) {
          throw new HttpError(400, "Please enter a message.");
        }
        const lower = q.toLowerCase();

        const groqKey = process.env.GROQ_API_KEY?.trim();
        const openaiKey = process.env.OPENAI_API_KEY?.trim();
        const geminiKey = process.env.GEMINI_API_KEY?.trim();
        if (!groqKey && !openaiKey && !geminiKey) {
          throw new HttpError(
            500,
            "No AI API key configured. Add GROQ_API_KEY or GEMINI_API_KEY in Vercel Environment Variables."
          );
        }

        const [b, a, c, last, recentHistory] = await Promise.all([
          calcFare(VehicleCategory.BIKE, 6, false),
          calcFare(VehicleCategory.AUTO, 6, false),
          calcFare(VehicleCategory.CAR, 6, false),
          prisma.ride.findFirst({
            where: { riderId: authUser.id },
            orderBy: { createdAt: "desc" },
          }),
          prisma.assistantMessage.findMany({
            where: { userId: authUser.id },
            orderBy: { createdAt: "desc" },
            take: 6,
            select: { sender: true, text: true },
          }),
        ]);

        const historyOrdered = [...recentHistory].reverse();
        let reply = "";
        let actionCard: any = null;
        const providerErrors: string[] = [];

        if (lower.includes("fare") || lower.includes("cheaper") || lower.includes("price")) {
          actionCard = { type: "ESTIMATE", data: { cheapest: `Bike (~₹${b})` } };
        }

        const systemContext = [
          `You are the GETRYDE AI Ride Assistant. Be concise, helpful, and friendly.`,
          `Current user: ${authUser.name} (${authUser.role}).`,
          `Sample 6 km platform fares: Bike ~₹${b}, Auto ~₹${a}, Car ~₹${c}.`,
          last
            ? `User's most recent ride (${last.status}): ${last.vehicleCategory} from ${last.pickupAddress} to ${last.dropoffAddress}, fare ₹${last.finalFare || last.suggestedFare || 0}.`
            : `User has no previous rides yet.`,
          `Features: Live GPS pickup, Pin on Map, Smart Ride Pooling (30% off), Smart Fare Negotiation, 24/7 Safety & SOS.`,
        ].join("\n");

        const openAiMessages = [
          { role: "system", content: systemContext },
          ...historyOrdered.map((m) => ({
            role: m.sender === "assistant" ? "assistant" : "user",
            content: m.text,
          })),
          { role: "user", content: q },
        ];

        // 1. Groq (preferred when gsk_ key is present — fast, free tier)
        if (groqKey && groqKey.startsWith("gsk_")) {
          for (const model of ["llama-3.1-8b-instant", "llama-3.3-70b-versatile"]) {
            try {
              const gRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${groqKey}`,
                },
                signal: AbortSignal.timeout(5000),
                body: JSON.stringify({ model, messages: openAiMessages }),
              });
              if (gRes.ok) {
                const data = await gRes.json();
                const text = data?.choices?.[0]?.message?.content;
                if (text) {
                  reply = String(text).trim();
                  break;
                }
              } else {
                const errJson = await gRes.json().catch(() => ({}));
                providerErrors.push(
                  `Groq ${model} (${gRes.status}): ${errJson?.error?.message || gRes.statusText}`
                );
                if (gRes.status === 401) break;
              }
            } catch (e: any) {
              providerErrors.push(`Groq ${model}: ${e?.message || "timeout"}`);
            }
          }
        } else if (groqKey) {
          providerErrors.push("GROQ_API_KEY does not start with gsk_");
        }

        // 2. OpenAI (optional when sk- key is present)
        if (!reply && openaiKey && openaiKey.startsWith("sk-")) {
          try {
            const oRes = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${openaiKey}`,
              },
              signal: AbortSignal.timeout(6000),
              body: JSON.stringify({ model: "gpt-4o-mini", messages: openAiMessages }),
            });
            if (oRes.ok) {
              const data = await oRes.json();
              const text = data?.choices?.[0]?.message?.content;
              if (text) reply = String(text).trim();
            } else {
              const errJson = await oRes.json().catch(() => ({}));
              providerErrors.push(
                `OpenAI (${oRes.status}): ${errJson?.error?.message || oRes.statusText}`
              );
            }
          } catch (e: any) {
            providerErrors.push(`OpenAI: ${e?.message || "timeout"}`);
          }
        }

        // 3. Gemini (current supported non-deprecated models; 2.0-flash was shut down and 2.5-flash deprecated)
        if (!reply && geminiKey) {
          const geminiContents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
          for (const m of historyOrdered) {
            const role = m.sender === "assistant" ? "model" : "user";
            if (geminiContents.length === 0 && role === "model") continue;
            const prev = geminiContents[geminiContents.length - 1];
            if (prev && prev.role === role) {
              prev.parts[0].text += `\n${m.text}`;
            } else {
              geminiContents.push({ role, parts: [{ text: m.text }] });
            }
          }
          const lastTurn = geminiContents[geminiContents.length - 1];
          if (lastTurn && lastTurn.role === "user") {
            lastTurn.parts[0].text += `\n${q}`;
          } else {
            geminiContents.push({ role: "user", parts: [{ text: q }] });
          }
          const geminiModels = [
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-3.6-flash",
            "gemini-4-hydrogen",
          ];
          for (const model of geminiModels) {
            try {
              const gRes = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  signal: AbortSignal.timeout(6000),
                  body: JSON.stringify({
                    systemInstruction: { parts: [{ text: systemContext }] },
                    contents: geminiContents,
                  }),
                }
              );
              if (gRes.ok) {
                const gData = await gRes.json();
                const text = gData?.candidates?.[0]?.content?.parts
                  ?.map((p: any) => p?.text || "")
                  .join("")
                  .trim();
                if (text) {
                  reply = text;
                  break;
                }
              } else {
                const errJson = await gRes.json().catch(() => ({}));
                providerErrors.push(
                  `Gemini ${model} (${gRes.status}): ${errJson?.error?.message || gRes.statusText}`
                );
                if (gRes.status === 400 || gRes.status === 403) {
                  const msg = String(errJson?.error?.message || "").toLowerCase();
                  if (msg.includes("api key") || msg.includes("permission")) break;
                }
              }
            } catch (e: any) {
              providerErrors.push(`Gemini ${model}: ${e?.message || "timeout"}`);
            }
          }
        }

        if (!reply) {
          console.error("[assistant] All AI providers failed:", providerErrors);
          const summary = providerErrors.slice(0, 2).join(" | ") || "No AI provider responded";
          throw new HttpError(503, `AI service unavailable (${summary}). Please try again.`);
        }

        await prisma.assistantMessage.create({
          data: { userId: authUser.id, sender: "user", text: q },
        });
        const saved = await prisma.assistantMessage.create({
          data: { userId: authUser.id, sender: "assistant", text: reply, actionCard: actionCard || undefined },
        });
        return NextResponse.json({ success: true, data: saved, reply, actionCard }, { status: 201 });
      }
    }

    // ==================== ADMIN ====================
    if (path.startsWith("admin/")) {
      const admin = await requireAuth(req, [UserRole.ADMIN, UserRole.SUPER_ADMIN]);
      if (method === "GET" && path === "admin/stats") {
        const [totalRiders, totalDrivers, verifiedDrivers, pendingDrivers, totalRides, completed] =
          await Promise.all([
            prisma.user.count({ where: { role: UserRole.RIDER } }),
            prisma.user.count({ where: { role: UserRole.DRIVER } }),
            prisma.driverProfile.count({ where: { status: "APPROVED" } }),
            prisma.driverProfile.count({ where: { status: "PENDING" } }),
            prisma.ride.count(),
            prisma.ride.findMany({
              where: { status: RideStatus.TRIP_COMPLETED },
              select: { finalFare: true, platformFee: true },
            }),
          ]);
        return NextResponse.json({
          success: true,
          data: {
            stats: {
              totalRiders,
              totalDrivers,
              verifiedDrivers,
              pendingDrivers,
              totalRides,
              activeRides: 0,
              grossRevenue: completed.reduce((s, r) => s + (r.finalFare || 0), 0),
              platformCommissionTaken: completed.reduce((s, r) => s + (r.platformFee || 0), 0),
            },
            pendingDriverProfiles: await prisma.driverProfile.findMany({
              where: { status: "PENDING" },
              include: { user: { select: { id: true, name: true, phone: true } }, vehicles: true },
              take: 10,
            }),
          },
        });
      }
      if (method === "GET" && path === "admin/users") {
        const users = await prisma.user.findMany({
          select: { id: true, name: true, phone: true, email: true, role: true, status: true },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: users });
      }
      if (method === "PATCH" && path.startsWith("admin/users/") && path.endsWith("/status")) {
        const id = path.split("/")[2];
        const body = await readJson(req);
        const updated = await prisma.user.update({
          where: { id },
          data: { status: body.status as UserStatus },
          select: { id: true, name: true, phone: true, role: true, status: true },
        });
        return NextResponse.json({ success: true, data: updated });
      }
      if (method === "GET" && path === "admin/drivers") {
        const drivers = await prisma.driverProfile.findMany({
          include: { user: { select: { id: true, name: true, phone: true } }, vehicles: true },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: drivers });
      }
      if (method === "POST" && path.startsWith("admin/drivers/") && path.endsWith("/approve")) {
        const id = path.split("/")[2];
        const updated = await prisma.driverProfile.update({
          where: { id },
          data: { status: "APPROVED", approvedAt: new Date(), approvedBy: admin.id },
        });
        return NextResponse.json({ success: true, data: updated });
      }
      if (method === "POST" && path.startsWith("admin/drivers/") && path.endsWith("/reject")) {
        const id = path.split("/")[2];
        const updated = await prisma.driverProfile.update({
          where: { id },
          data: { status: "REJECTED" },
        });
        return NextResponse.json({ success: true, data: updated });
      }
      if (method === "GET" && path === "admin/rides") {
        const rides = await prisma.ride.findMany({
          include: {
            rider: { select: { id: true, name: true, phone: true } },
            driver: { select: { id: true, name: true, phone: true } },
          },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: rides });
      }
      if (method === "GET" && path === "admin/payments") {
        const payments = await prisma.payment.findMany({
          include: { user: { select: { id: true, name: true, phone: true } }, refunds: true },
          orderBy: { createdAt: "desc" },
        });
        return NextResponse.json({ success: true, data: payments });
      }
      if (method === "GET" && path === "admin/pricing") {
        const rules = await prisma.pricingRule.findMany({ orderBy: { vehicleCategory: "asc" } });
        return NextResponse.json({ success: true, data: { rules, commissionPercentage: 15 } });
      }
      if (method === "POST" && path === "admin/pricing") {
        const body = await readJson(req);
        const updated = await prisma.pricingRule.upsert({
          where: { vehicleCategory: body.category as VehicleCategory },
          update: { baseFare: Number(body.baseFare), perKmRate: Number(body.perKmRate), minimumFare: Number(body.minimumFare || body.baseFare) },
          create: {
            vehicleCategory: body.category as VehicleCategory,
            baseFare: Number(body.baseFare),
            perKmRate: Number(body.perKmRate),
            perMinuteRate: 2,
            minimumFare: Number(body.minimumFare || body.baseFare),
          },
        });
        return NextResponse.json({ success: true, data: updated });
      }
    }

    return NextResponse.json({ success: false, message: `Endpoint /api/${path} not found` }, { status: 404 });
  } catch (err) {
    return jsonError(err);
  }
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PATCH = handleRequest;
export const DELETE = handleRequest;
