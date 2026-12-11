import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import {
  CreateSavedLocationDto,
  CreateEmergencyContactDto,
  CreateScheduledRideDto,
} from "./dto/rider.dto";
import {
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  RideStatus,
  ScheduledRideStatus,
  VehicleCategory,
} from "@getryde/shared";

@Injectable()
export class RiderService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureRiderProfile(userId: string) {
    let profile = await this.prisma.riderProfile.findUnique({ where: { userId } });
    if (!profile) {
      profile = await this.prisma.riderProfile.create({ data: { userId } });
    }
    return profile;
  }

  async getDashboard(userId: string) {
    const profile = await this.ensureRiderProfile(userId);

    const [
      completedRidesCount,
      totalRidesCount,
      activeRide,
      recentRides,
      savedLocations,
      safetyContactsCount,
      notifications,
      unreadNotificationsCount,
      poolingEntries,
    ] = await Promise.all([
      this.prisma.ride.count({
        where: { riderId: userId, status: RideStatus.TRIP_COMPLETED },
      }),
      this.prisma.ride.count({ where: { riderId: userId } }),
      this.prisma.ride.findFirst({
        where: {
          riderId: userId,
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
        include: {
          driver: { select: { id: true, name: true, phone: true } },
          vehicle: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.ride.findMany({
        where: { riderId: userId },
        include: {
          driver: { select: { id: true, name: true } },
          vehicle: true,
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      this.prisma.savedLocation.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.emergencyContact.count({ where: { userId } }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.poolingPassenger.findMany({
        where: { riderProfileId: profile.id },
        select: { estimatedSavings: true },
      }),
    ]);

    const poolingSavings = poolingEntries.reduce(
      (sum, entry) => sum + (entry.estimatedSavings || 0),
      0
    );

    return {
      success: true,
      data: {
        stats: {
          totalTripsTaken: completedRidesCount,
          totalBookingsCount: totalRidesCount,
          avgRating: profile.avgRating || 0,
          poolingSavings: Math.round(poolingSavings),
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
    };
  }

  async getRides(userId: string, status?: string, search?: string) {
    const where: any = { riderId: userId };

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { id: { contains: q, mode: "insensitive" } },
        { pickupAddress: { contains: q, mode: "insensitive" } },
        { dropoffAddress: { contains: q, mode: "insensitive" } },
        { driver: { name: { contains: q, mode: "insensitive" } } },
      ];
    }

    const rides = await this.prisma.ride.findMany({
      where,
      include: {
        driver: { select: { id: true, name: true, phone: true } },
        vehicle: true,
        payments: true,
        ratings: { where: { raterId: userId } },
      },
      orderBy: { createdAt: "desc" },
    });

    return { success: true, data: rides };
  }

  async getSavedLocations(userId: string) {
    const locations = await this.prisma.savedLocation.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: locations };
  }

  async addSavedLocation(userId: string, dto: CreateSavedLocationDto) {
    const created = await this.prisma.savedLocation.create({
      data: {
        userId,
        label: dto.label.trim(),
        address: dto.address.trim(),
        latitude: dto.latitude ?? 12.9716,
        longitude: dto.longitude ?? 77.5946,
      },
    });
    return { success: true, data: created };
  }

  async deleteSavedLocation(userId: string, id: string) {
    const existing = await this.prisma.savedLocation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Saved location not found");
    if (existing.userId !== userId) {
      throw new ForbiddenException("Cannot delete another user's saved location");
    }
    await this.prisma.savedLocation.delete({ where: { id } });
    return { success: true };
  }

  async getEmergencyContacts(userId: string) {
    const contacts = await this.prisma.emergencyContact.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: contacts };
  }

  async addEmergencyContact(userId: string, dto: CreateEmergencyContactDto) {
    const created = await this.prisma.emergencyContact.create({
      data: {
        userId,
        name: dto.name.trim(),
        phone: dto.phone.trim(),
        relation: dto.relation?.trim() || null,
      },
    });
    return { success: true, data: created };
  }

  async deleteEmergencyContact(userId: string, id: string) {
    const existing = await this.prisma.emergencyContact.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Emergency contact not found");
    if (existing.userId !== userId) {
      throw new ForbiddenException("Cannot delete another user's emergency contact");
    }
    await this.prisma.emergencyContact.delete({ where: { id } });
    return { success: true };
  }

  async getScheduledRides(userId: string) {
    const rides = await this.prisma.scheduledRide.findMany({
      where: { userId, status: { not: ScheduledRideStatus.CANCELLED } },
      orderBy: { scheduledAt: "asc" },
    });
    return { success: true, data: rides };
  }

  async createScheduledRide(userId: string, dto: CreateScheduledRideDto) {
    const scheduledDate = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new BadRequestException("Invalid schedule date and time");
    }

    const rule = await this.prisma.pricingRule.findUnique({
      where: { vehicleCategory: dto.vehicleCategory },
    });

    const estimatedFare = rule
      ? Math.round(rule.baseFare + 8 * rule.perKmRate)
      : dto.vehicleCategory === VehicleCategory.CAR
      ? 250
      : dto.vehicleCategory === VehicleCategory.AUTO
      ? 160
      : 100;

    const created = await this.prisma.scheduledRide.create({
      data: {
        userId,
        vehicleCategory: dto.vehicleCategory,
        pickupAddress: dto.pickupAddress.trim(),
        pickupLatitude: dto.pickupLatitude ?? 12.9716,
        pickupLongitude: dto.pickupLongitude ?? 77.5946,
        dropoffAddress: dto.dropoffAddress.trim(),
        dropoffLatitude: dto.dropoffLatitude ?? 12.9352,
        dropoffLongitude: dto.dropoffLongitude ?? 77.6245,
        scheduledAt: scheduledDate,
        estimatedFare,
        notes: dto.notes?.trim() || null,
      },
    });

    await this.prisma.notification.create({
      data: {
        userId,
        type: NotificationType.RIDE_UPDATE,
        title: "Ride Scheduled",
        message: `Scheduled ${dto.vehicleCategory} from ${dto.pickupAddress} to ${dto.dropoffAddress}.`,
      },
    });

    return { success: true, data: created };
  }

  async cancelScheduledRide(userId: string, id: string) {
    const existing = await this.prisma.scheduledRide.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Scheduled ride not found");
    if (existing.userId !== userId) {
      throw new ForbiddenException("Cannot cancel another user's scheduled ride");
    }

    const updated = await this.prisma.scheduledRide.update({
      where: { id },
      data: { status: ScheduledRideStatus.CANCELLED },
    });

    return { success: true, data: updated };
  }

  async getPayments(userId: string) {
    const profile = await this.ensureRiderProfile(userId);
    const payments = await this.prisma.payment.findMany({
      where: { userId },
      include: {
        ride: {
          select: {
            id: true,
            pickupAddress: true,
            dropoffAddress: true,
            vehicleCategory: true,
          },
        },
        refunds: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return {
      success: true,
      data: {
        walletBalance: profile.walletBalance || 0,
        payments,
      },
    };
  }

  async topupWallet(userId: string, amount: number) {
    const profile = await this.ensureRiderProfile(userId);

    const [updatedProfile, payment] = await this.prisma.$transaction([
      this.prisma.riderProfile.update({
        where: { id: profile.id },
        data: { walletBalance: { increment: amount } },
      }),
      this.prisma.payment.create({
        data: {
          userId,
          amount,
          currency: "INR",
          method: PaymentMethod.WALLET,
          status: PaymentStatus.CAPTURED,
          paidAt: new Date(),
          metadata: { type: "WALLET_TOPUP", description: "GETRYDE Wallet Top-up" },
        },
      }),
    ]);

    await this.prisma.notification.create({
      data: {
        userId,
        type: NotificationType.PAYMENT,
        title: "Wallet Credited",
        message: `₹${amount} added to your GETRYDE wallet.`,
      },
    });

    return {
      success: true,
      data: {
        walletBalance: updatedProfile.walletBalance,
        payment,
      },
    };
  }

  async getNotifications(userId: string) {
    const notifications = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return { success: true, data: notifications };
  }

  async markNotificationRead(userId: string, id: string) {
    const existing = await this.prisma.notification.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Notification not found");
    if (existing.userId !== userId) {
      throw new ForbiddenException("Cannot access another user's notification");
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
    return { success: true, data: updated };
  }

  async markAllNotificationsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { success: true };
  }
}
