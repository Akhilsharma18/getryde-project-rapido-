import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";
import { PrismaService } from "@/database/prisma.service";
import {
  SendOtpDto,
  VerifyOtpDto,
  RegisterUserDto,
  LoginDto,
  UpdateProfileDto,
} from "./dto/auth.dto";
import { UserRole } from "@getryde/shared";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService
  ) {}

  normalizePhone(raw: string): string {
    const cleaned = raw.replace(/[\s\-()]/g, "");
    if (/^\d{10}$/.test(cleaned)) {
      return `+91${cleaned}`;
    }
    if (/^\+\d{10,15}$/.test(cleaned)) {
      return cleaned;
    }
    throw new BadRequestException("Please enter a valid 10-digit mobile number");
  }

  sanitizeUser(user: any) {
    if (!user) return null;
    const { passwordHash, ...safe } = user;
    return safe;
  }

  private async issueSessionTokens(user: any) {
    const payload = { sub: user.id, phone: user.phone, role: user.role };
    const accessToken = this.jwtService.sign(payload, { expiresIn: "15m" });
    const refreshToken = this.jwtService.sign(
      { ...payload, jti: crypto.randomUUID() },
      { expiresIn: "7d" }
    );

    await this.prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  async register(dto: RegisterUserDto) {
    if (dto.role !== UserRole.RIDER && dto.role !== UserRole.DRIVER) {
      throw new ForbiddenException("Self-registration is only available for Rider and Driver accounts");
    }

    const phone = this.normalizePhone(dto.phone);
    const email = dto.email?.trim() ? dto.email.trim().toLowerCase() : null;
    const name = dto.name.trim();

    const existingPhone = await this.prisma.user.findUnique({ where: { phone } });
    if (existingPhone) {
      throw new ConflictException("An account with this mobile number already exists");
    }

    if (email) {
      const existingEmail = await this.prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        throw new ConflictException("An account with this email address already exists");
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        phone,
        email,
        name,
        passwordHash,
        role: dto.role,
        isVerified: true,
        lastLoginAt: new Date(),
        riderProfile:
          dto.role === UserRole.RIDER
            ? { create: { totalRides: 0, totalSpent: 0, walletBalance: 0, avgRating: 0 } }
            : undefined,
        driverProfile:
          dto.role === UserRole.DRIVER
            ? { create: { totalRides: 0, totalEarnings: 0, avgRating: 0 } }
            : undefined,
      },
      include: { riderProfile: true, driverProfile: true },
    });

    const tokens = await this.issueSessionTokens(user);

    return {
      success: true,
      data: {
        user: this.sanitizeUser(user),
        ...tokens,
      },
    };
  }

  async login(dto: LoginDto) {
    const rawIdentifier = dto.identifier.trim();
    const isEmail = rawIdentifier.includes("@");

    const where = isEmail
      ? { email: rawIdentifier.toLowerCase() }
      : { phone: this.normalizePhone(rawIdentifier) };

    const user = await this.prisma.user.findUnique({
      where,
      include: { riderProfile: true, driverProfile: true },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException("Invalid mobile number/email or password");
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException("Invalid mobile number/email or password");
    }

    if (user.status !== "ACTIVE") {
      throw new ForbiddenException(`Your account is ${user.status.toLowerCase()}`);
    }

    if (dto.role) {
      const matchesRole =
        dto.role === user.role ||
        (dto.role === UserRole.ADMIN && user.role === UserRole.SUPER_ADMIN);
      if (!matchesRole) {
        throw new ForbiddenException(
          `This account is registered as ${user.role}. Please select the ${user.role} login option.`
        );
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      include: { riderProfile: true, driverProfile: true },
    });

    const tokens = await this.issueSessionTokens(updatedUser);

    return {
      success: true,
      data: {
        user: this.sanitizeUser(updatedUser),
        ...tokens,
      },
    };
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { token: refreshToken, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return { success: true, message: "Logged out cleanly" };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        riderProfile: true,
        driverProfile: {
          include: { vehicles: true, documents: true },
        },
      },
    });
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    return {
      success: true,
      data: this.sanitizeUser(user),
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const email = dto.email !== undefined ? (dto.email.trim() ? dto.email.trim().toLowerCase() : null) : undefined;

    if (email) {
      const existing = await this.prisma.user.findFirst({
        where: { email, NOT: { id: userId } },
      });
      if (existing) {
        throw new ConflictException("Email address is already in use by another account");
      }
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { riderProfile: true },
    });
    if (!existingUser) {
      throw new UnauthorizedException("User not found");
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        email,
        riderProfile:
          dto.preferredVehicle && existingUser.riderProfile
            ? { update: { preferredVehicle: dto.preferredVehicle } }
            : undefined,
      },
      include: { riderProfile: true, driverProfile: true },
    });

    return {
      success: true,
      data: this.sanitizeUser(updated),
    };
  }

  async sendOtp(dto: SendOtpDto) {
    const phone = this.normalizePhone(dto.phone);
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (!existing) {
      throw new BadRequestException("No registered account found for this mobile number. Please register first.");
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await this.prisma.otpCode.create({
      data: {
        phone,
        code,
        userId: existing.id,
        expiresAt,
      },
    });

    return {
      success: true,
      message: "OTP sent successfully to " + phone,
      debugCode: process.env.NODE_ENV !== "production" ? code : undefined,
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    if (!/^\d{6}$/.test(dto.code)) {
      throw new BadRequestException("Invalid 6-digit OTP code");
    }

    const phone = this.normalizePhone(dto.phone);
    const otpRecord = await this.prisma.otpCode.findFirst({
      where: {
        phone,
        verifiedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord || otpRecord.attempts >= 5) {
      throw new UnauthorizedException("OTP expired or too many failed attempts");
    }

    if (otpRecord.code !== dto.code) {
      await this.prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException("Incorrect OTP code");
    }

    await this.prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: { verifiedAt: new Date() },
    });

    const user = await this.prisma.user.findUnique({
      where: { phone },
      include: { riderProfile: true, driverProfile: true },
    });

    if (!user) {
      throw new UnauthorizedException("Account not found");
    }

    const tokens = await this.issueSessionTokens(user);
    return {
      success: true,
      data: {
        user: this.sanitizeUser(user),
        ...tokens,
      },
    };
  }

  async refreshTokens(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException("Refresh token is required");
    }

    let decoded: any;
    try {
      decoded = this.jwtService.verify(refreshToken);
    } catch {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || stored.userId !== decoded.sub) {
      throw new UnauthorizedException("Refresh token has been revoked or expired");
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueSessionTokens(stored.user);
    return {
      success: true,
      data: tokens,
    };
  }
}
