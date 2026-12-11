import {
  Injectable,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import {
  UpdateAvailabilityDto,
  UpsertVehicleDto,
  SubmitDocumentDto,
} from "./dto/driver.dto";
import {
  DriverAvailability,
  NotificationType,
  RideStatus,
  VehicleCategory,
} from "@getryde/shared";

@Injectable()
export class DriverService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureDriverProfile(userId: string) {
    let profile = await this.prisma.driverProfile.findUnique({
      where: { userId },
      include: { vehicles: true, documents: true },
    });
    if (!profile) {
      profile = await this.prisma.driverProfile.create({
        data: { userId },
        include: { vehicles: true, documents: true },
      });
    }
    return profile;
  }

  async getDashboard(userId: string) {
    const profile = await this.ensureDriverProfile(userId);
    const activeVehicle = profile.vehicles.find((v) => v.isActive) || profile.vehicles[0] || null;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 6);

    const [
      todayEarningsRows,
      weekEarningsRows,
      availableEarningsRows,
      completedTripsCount,
      ratingsCount,
      recentTrips,
      notifications,
      openRequests,
    ] = await Promise.all([
      this.prisma.earning.findMany({
        where: { driverProfileId: profile.id, date: { gte: startOfToday } },
      }),
      this.prisma.earning.findMany({
        where: { driverProfileId: profile.id, date: { gte: startOfWeek } },
      }),
      this.prisma.earning.findMany({
        where: { driverProfileId: profile.id, payoutStatus: "AVAILABLE" },
      }),
      this.prisma.ride.count({
        where: { driverId: userId, status: RideStatus.TRIP_COMPLETED },
      }),
      this.prisma.rating.count({ where: { ratedId: userId } }),
      this.prisma.ride.findMany({
        where: { driverId: userId, status: RideStatus.TRIP_COMPLETED },
        include: { rider: { select: { id: true, name: true } } },
        orderBy: { completedAt: "desc" },
        take: 5,
      }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      profile.availability === DriverAvailability.ONLINE
        ? this.prisma.ride.findMany({
            where: {
              status: { in: [RideStatus.REQUESTED, RideStatus.OFFER_PENDING] },
              driverId: null,
              riderId: { not: userId },
              ...(activeVehicle ? { vehicleCategory: activeVehicle.category } : {}),
            },
            include: {
              rider: { select: { id: true, name: true, riderProfile: { select: { avgRating: true } } } },
              offers: { orderBy: { createdAt: "desc" }, take: 1 },
            },
            orderBy: { createdAt: "desc" },
            take: 10,
          })
        : Promise.resolve([]),
    ]);

    const sumNet = (rows: { netAmount: number }[]) =>
      Number(rows.reduce((acc, r) => acc + r.netAmount, 0).toFixed(2));

    return {
      success: true,
      data: {
        profile: {
          id: profile.id,
          status: profile.status,
          availability: profile.availability,
          totalRides: completedTripsCount,
          totalEarnings: profile.totalEarnings || 0,
          avgRating: profile.avgRating || 0,
          ratingsCount,
        },
        activeVehicle,
        documentsCount: profile.documents.length,
        metrics: {
          todayNetEarnings: sumNet(todayEarningsRows),
          todayTripsCount: todayEarningsRows.length,
          weeklyNetEarnings: sumNet(weekEarningsRows),
          availableForPayout: sumNet(availableEarningsRows),
          commissionPercent: 15,
        },
        incomingRequests: openRequests,
        recentTrips,
        notifications,
      },
    };
  }

  async updateAvailability(userId: string, dto: UpdateAvailabilityDto) {
    const profile = await this.ensureDriverProfile(userId);

    if (dto.availability === DriverAvailability.ONLINE && profile.vehicles.length === 0) {
      throw new BadRequestException(
        "Please register your vehicle in My Vehicle before going online."
      );
    }

    const updated = await this.prisma.driverProfile.update({
      where: { id: profile.id },
      data: {
        availability: dto.availability,
        currentLatitude: dto.latitude ?? profile.currentLatitude,
        currentLongitude: dto.longitude ?? profile.currentLongitude,
        lastLocationAt: new Date(),
      },
    });

    return { success: true, data: updated };
  }

  async getOpenRequests(userId: string) {
    const profile = await this.ensureDriverProfile(userId);
    const activeVehicle = profile.vehicles.find((v) => v.isActive) || profile.vehicles[0] || null;

    const requests = await this.prisma.ride.findMany({
      where: {
        status: { in: [RideStatus.REQUESTED, RideStatus.OFFER_PENDING] },
        driverId: null,
        riderId: { not: userId },
        ...(activeVehicle ? { vehicleCategory: activeVehicle.category } : {}),
      },
      include: {
        rider: {
          select: {
            id: true,
            name: true,
            riderProfile: { select: { avgRating: true } },
          },
        },
        offers: { orderBy: { createdAt: "desc" }, take: 3 },
      },
      orderBy: { createdAt: "desc" },
    });

    return {
      success: true,
      data: {
        availability: profile.availability,
        hasVehicle: profile.vehicles.length > 0,
        requests,
      },
    };
  }

  async getActiveRide(userId: string) {
    const ride = await this.prisma.ride.findFirst({
      where: {
        driverId: userId,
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

    return { success: true, data: ride };
  }

  async getEarnings(userId: string) {
    const profile = await this.ensureDriverProfile(userId);
    const [earnings, payouts] = await Promise.all([
      this.prisma.earning.findMany({
        where: { driverProfileId: profile.id },
        orderBy: { date: "desc" },
      }),
      this.prisma.driverPayout.findMany({
        where: { driverProfileId: profile.id },
        orderBy: { settledAt: "desc" },
      }),
    ]);

    const availableAmount = Number(
      earnings
        .filter((e) => e.payoutStatus === "AVAILABLE")
        .reduce((acc, e) => acc + e.netAmount, 0)
        .toFixed(2)
    );
    const grossTotal = Number(
      earnings.reduce((acc, e) => acc + e.amount, 0).toFixed(2)
    );
    const platformFeeTotal = Number(
      earnings.reduce((acc, e) => acc + e.platformFee, 0).toFixed(2)
    );
    const netTotal = Number(
      earnings.reduce((acc, e) => acc + e.netAmount, 0).toFixed(2)
    );

    // Build last 7 days breakdown from real earnings
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const weeklySeries: { day: string; gross: number; net: number; trips: number }[] = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const dayRows = earnings.filter((e) => e.date >= d && e.date < next);
      weeklySeries.push({
        day: dayNames[d.getDay()],
        gross: Number(dayRows.reduce((s, r) => s + r.amount, 0).toFixed(2)),
        net: Number(dayRows.reduce((s, r) => s + r.netAmount, 0).toFixed(2)),
        trips: dayRows.length,
      });
    }

    return {
      success: true,
      data: {
        summary: {
          availableForSettlement: availableAmount,
          grossTotal,
          platformFeeTotal,
          netTotal,
          tripsCount: earnings.length,
        },
        weeklySeries,
        payouts,
        earnings,
      },
    };
  }

  async requestPayout(userId: string, accountLabel?: string) {
    const profile = await this.ensureDriverProfile(userId);
    const available = await this.prisma.earning.findMany({
      where: { driverProfileId: profile.id, payoutStatus: "AVAILABLE" },
    });

    const totalNet = Number(
      available.reduce((acc, e) => acc + e.netAmount, 0).toFixed(2)
    );
    if (totalNet <= 0) {
      throw new BadRequestException("No settled ride earnings available for payout yet.");
    }

    const payout = await this.prisma.$transaction(async (tx) => {
      const created = await tx.driverPayout.create({
        data: {
          driverProfileId: profile.id,
          amount: totalNet,
          accountLabel: accountLabel?.trim() || "Primary Bank / UPI",
          status: "SETTLED",
        },
      });

      await tx.earning.updateMany({
        where: { id: { in: available.map((a) => a.id) } },
        data: { payoutStatus: "SETTLED", payoutId: created.id },
      });

      await tx.notification.create({
        data: {
          userId,
          type: NotificationType.PAYMENT,
          title: "Payout Settled",
          message: `₹${totalNet.toFixed(2)} payout initiated to ${created.accountLabel}.`,
        },
      });

      return created;
    });

    return { success: true, data: payout };
  }

  async getHistory(userId: string) {
    const trips = await this.prisma.ride.findMany({
      where: {
        driverId: userId,
        status: { in: [RideStatus.TRIP_COMPLETED, RideStatus.CANCELLED] },
      },
      include: {
        rider: { select: { id: true, name: true } },
        ratings: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return { success: true, data: trips };
  }

  async getVehicle(userId: string) {
    const profile = await this.ensureDriverProfile(userId);
    const vehicle = profile.vehicles.find((v) => v.isActive) || profile.vehicles[0] || null;
    return { success: true, data: vehicle };
  }

  async upsertVehicle(userId: string, dto: UpsertVehicleDto) {
    const profile = await this.ensureDriverProfile(userId);
    const plate = dto.plateNumber.trim().toUpperCase();

    const plateOwner = await this.prisma.vehicle.findUnique({
      where: { plateNumber: plate },
    });
    if (plateOwner && plateOwner.driverProfileId !== profile.id) {
      throw new ConflictException("This registration plate is already registered to another driver");
    }

    const existing = profile.vehicles[0];
    const seatingCapacity =
      dto.category === VehicleCategory.BIKE ? 1 : dto.category === VehicleCategory.AUTO ? 3 : 4;

    const vehicle = existing
      ? await this.prisma.vehicle.update({
          where: { id: existing.id },
          data: {
            category: dto.category,
            make: dto.make.trim(),
            model: dto.model.trim(),
            year: dto.year,
            color: dto.color.trim(),
            plateNumber: plate,
            seatingCapacity,
            isActive: true,
          },
        })
      : await this.prisma.vehicle.create({
          data: {
            driverProfileId: profile.id,
            category: dto.category,
            make: dto.make.trim(),
            model: dto.model.trim(),
            year: dto.year,
            color: dto.color.trim(),
            plateNumber: plate,
            seatingCapacity,
            isActive: true,
            status: "APPROVED",
          },
        });

    return { success: true, data: vehicle };
  }

  async getDocuments(userId: string) {
    const profile = await this.ensureDriverProfile(userId);
    return { success: true, data: profile.documents };
  }

  async submitDocument(userId: string, dto: SubmitDocumentDto) {
    const profile = await this.ensureDriverProfile(userId);

    const existing = profile.documents.find((d) => d.type === dto.type);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;

    const doc = existing
      ? await this.prisma.driverDocument.update({
          where: { id: existing.id },
          data: {
            fileName: dto.fileName.trim(),
            fileUrl: dto.fileUrl?.trim() || `/uploads/kyc/${dto.fileName.trim()}`,
            status: "PENDING",
            expiresAt,
          },
        })
      : await this.prisma.driverDocument.create({
          data: {
            driverProfileId: profile.id,
            type: dto.type,
            fileName: dto.fileName.trim(),
            fileUrl: dto.fileUrl?.trim() || `/uploads/kyc/${dto.fileName.trim()}`,
            status: "PENDING",
            expiresAt,
          },
        });

    return { success: true, data: doc };
  }
}
