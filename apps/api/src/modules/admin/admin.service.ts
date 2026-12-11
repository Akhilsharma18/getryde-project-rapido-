import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import { RideStatus, UserRole, UserStatus, VehicleCategory } from "@getryde/shared";

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardStats() {
    const [
      totalRiders,
      totalDrivers,
      verifiedDrivers,
      pendingDrivers,
      totalRides,
      activeRides,
      completedRides,
      pendingDriverProfiles,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: UserRole.RIDER } }),
      this.prisma.user.count({ where: { role: UserRole.DRIVER } }),
      this.prisma.driverProfile.count({ where: { status: "APPROVED" } }),
      this.prisma.driverProfile.count({ where: { status: "PENDING" } }),
      this.prisma.ride.count(),
      this.prisma.ride.count({
        where: {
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
      }),
      this.prisma.ride.findMany({
        where: { status: RideStatus.TRIP_COMPLETED },
        select: { finalFare: true, platformFee: true },
      }),
      this.prisma.driverProfile.findMany({
        where: { status: "PENDING" },
        include: {
          user: { select: { id: true, name: true, phone: true, email: true } },
          vehicles: true,
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const grossRevenue = Number(
      completedRides.reduce((s, r) => s + (r.finalFare || 0), 0).toFixed(2)
    );
    const platformCommissionTaken = Number(
      completedRides.reduce((s, r) => s + (r.platformFee || 0), 0).toFixed(2)
    );

    return {
      success: true,
      data: {
        stats: {
          totalRiders,
          totalDrivers,
          verifiedDrivers,
          pendingDrivers,
          totalRides,
          activeRides,
          grossRevenue,
          platformCommissionTaken,
        },
        pendingDriverProfiles,
      },
    };
  }

  async getUsers() {
    const users = await this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        riderProfile: { select: { totalRides: true } },
        driverProfile: { select: { totalRides: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: users };
  }

  async updateUserStatus(userId: string, status: UserStatus) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException("User not found");
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: { id: true, name: true, phone: true, email: true, role: true, status: true },
    });
    return { success: true, data: updated };
  }

  async getDrivers() {
    const drivers = await this.prisma.driverProfile.findMany({
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        vehicles: true,
        documents: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: drivers };
  }

  async approveDriver(driverProfileId: string, adminId: string) {
    const profile = await this.prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
    });
    if (!profile) throw new NotFoundException("Driver profile not found");

    const updated = await this.prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: {
        status: "APPROVED",
        approvedAt: new Date(),
        approvedBy: adminId,
      },
    });
    return { success: true, data: updated };
  }

  async rejectDriver(driverProfileId: string, reason?: string) {
    const profile = await this.prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
    });
    if (!profile) throw new NotFoundException("Driver profile not found");

    const updated = await this.prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: {
        status: "REJECTED",
        rejectionReason: reason || "Verification requirements not met",
      },
    });
    return { success: true, data: updated };
  }

  async getRides() {
    const rides = await this.prisma.ride.findMany({
      include: {
        rider: { select: { id: true, name: true, phone: true } },
        driver: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { success: true, data: rides };
  }

  async getPayments() {
    const payments = await this.prisma.payment.findMany({
      include: {
        user: { select: { id: true, name: true, phone: true } },
        refunds: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { success: true, data: payments };
  }

  async getPricingRules() {
    const [rules, commission] = await Promise.all([
      this.prisma.pricingRule.findMany({ orderBy: { vehicleCategory: "asc" } }),
      this.prisma.platformCommission.findFirst({ where: { isActive: true } }),
    ]);
    return {
      success: true,
      data: {
        rules,
        commissionPercentage: commission?.percentage ?? 15,
      },
    };
  }

  async updatePricingRule(
    category: string,
    baseFare: number,
    perKmRate: number,
    minimumFare?: number
  ) {
    if (!Object.values(VehicleCategory).includes(category as VehicleCategory)) {
      throw new BadRequestException("Invalid vehicle category");
    }

    const updated = await this.prisma.pricingRule.upsert({
      where: { vehicleCategory: category as VehicleCategory },
      update: {
        baseFare,
        perKmRate,
        ...(minimumFare !== undefined ? { minimumFare } : {}),
      },
      create: {
        vehicleCategory: category as VehicleCategory,
        baseFare,
        perKmRate,
        perMinuteRate: 2.0,
        minimumFare: minimumFare ?? baseFare,
      },
    });
    return { success: true, data: updated };
  }
}
