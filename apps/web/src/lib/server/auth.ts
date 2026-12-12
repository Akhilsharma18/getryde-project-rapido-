import jwt from "jsonwebtoken";
import { NextRequest, NextResponse } from "next/server";
import { getPrisma } from "./prisma";
import { UserRole } from "@getryde/shared";

const JWT_SECRET = process.env.JWT_SECRET || "getryde-secret-super-key-2026";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function normalizePhone(raw: string): string {
  const cleaned = String(raw || "").replace(/[\s\-()]/g, "");
  if (/^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^\+\d{10,15}$/.test(cleaned)) {
    return cleaned;
  }
  throw new HttpError(400, "Please enter a valid 10-digit mobile number");
}

export function sanitizeUser(user: any) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

export function signTokenPair(user: { id: string; phone: string; role: string }) {
  const payload = { sub: user.id, phone: user.phone, role: user.role };
  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: "15m" });
  const refreshToken = jwt.sign(
    { ...payload, jti: crypto.randomUUID() },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
  return { accessToken, refreshToken };
}

export function verifyToken(token: string): any {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    throw new HttpError(401, "Session expired or invalid token");
  }
}

export async function requireAuth(req: NextRequest, allowedRoles?: UserRole[]) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new HttpError(401, "Authentication token is required");
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new HttpError(401, "Invalid authorization header");
  }

  const payload = verifyToken(token);
  if (!payload?.sub) {
    throw new HttpError(401, "Invalid token payload");
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      phone: true,
      email: true,
      name: true,
      avatarUrl: true,
      role: true,
      status: true,
    },
  });

  if (!user) {
    throw new HttpError(401, "User account no longer exists");
  }
  if (user.status !== "ACTIVE") {
    throw new HttpError(403, `Account is ${user.status.toLowerCase()}`);
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const effective: string[] =
      user.role === UserRole.SUPER_ADMIN
        ? [UserRole.SUPER_ADMIN, UserRole.ADMIN]
        : [user.role];
    if (!allowedRoles.some((r) => effective.includes(r))) {
      throw new HttpError(403, `Access denied for role ${user.role}`);
    }
  }

  return user;
}

export function jsonError(err: any) {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { success: false, statusCode: err.status, message: err.message },
      { status: err.status }
    );
  }
  const msg = String(err?.message || "Internal server error");
  if (
    msg.includes("Can't reach database server") ||
    msg.includes("Environment variable not found: DATABASE_URL") ||
    msg.includes("P1001")
  ) {
    return NextResponse.json(
      {
        success: false,
        statusCode: 503,
        message: "Database is not connected yet. Check your DATABASE_URL environment variable.",
      },
      { status: 503 }
    );
  }
  return NextResponse.json(
    { success: false, statusCode: 500, message: msg },
    { status: 500 }
  );
}
