import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import { PoolingStatus, RideStatus, VehicleCategory, NotificationType } from "@getryde/shared";

@Injectable()
export class PoolingService {
  constructor(private readonly prisma: PrismaService) {}

  async findCompatiblePools() {
    const groups = await this.prisma.poolingGroup.findMany({
      where: { status: PoolingStatus.OPEN },
      include: {
        ride: {
          select: {
            id: true,
            pickupAddress: true,
            dropoffAddress: true,
            vehicleCategory: true,
            baseFare: true,
            finalFare: true,
            createdAt: true,
          },
        },
        passengers: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const formatted = groups
      .filter((g) => g.currentPassengers < g.maxPassengers)
      .map((g) => {
        const soloFare = g.ride.baseFare || 150;
        const pooledFareShare = Math.round(soloFare * 0.7);
        return {
          poolingGroupId: g.id,
          rideId: g.rideId,
          corridorName: `${g.ride.pickupAddress} → ${g.ride.dropoffAddress}`,
          vehicleCategory: g.ride.vehicleCategory,
          currentPassengers: g.currentPassengers,
          maxCapacity: g.maxPassengers,
          seatsLeft: Math.max(0, g.maxPassengers - g.currentPassengers),
          estimatedDetourMinutes: 8,
          discountPercent: 30,
          standardSoloFare: soloFare,
          pooledFareShare,
          savings: Math.max(0, soloFare - pooledFareShare),
          createdAt: g.createdAt,
        };
      });

    return { success: true, data: formatted };
  }

  async createPool(
    userId: string,
    payload: {
      pickupAddress: string;
      dropoffAddress: string;
      vehicleCategory?: VehicleCategory;
    }
  ) {
    if (!payload.pickupAddress?.trim() || !payload.dropoffAddress?.trim()) {
      throw new BadRequestException("Pickup and destination addresses are required");
    }

    const category = payload.vehicleCategory || VehicleCategory.CAR;
    const baseFare = category === VehicleCategory.AUTO ? 120 : 210;
    const pooledFare = Math.round(baseFare * 0.7);

    let riderProfile = await this.prisma.riderProfile.findUnique({ where: { userId } });
    if (!riderProfile) {
      riderProfile = await this.prisma.riderProfile.create({ data: { userId } });
    }

    const group = await this.prisma.$transaction(async (tx) => {
      const ride = await tx.ride.create({
        data: {
          riderId: userId,
          vehicleCategory: category,
          status: RideStatus.REQUESTED,
          pickupAddress: payload.pickupAddress.trim(),
          pickupLatitude: 12.9716,
          pickupLongitude: 77.5946,
          dropoffAddress: payload.dropoffAddress.trim(),
          dropoffLatitude: 12.9352,
          dropoffLongitude: 77.6245,
          baseFare,
          suggestedFare: baseFare,
          finalFare: pooledFare,
          platformFee: Number((pooledFare * 0.15).toFixed(2)),
          driverEarning: Number((pooledFare * 0.85).toFixed(2)),
          isPooling: true,
        },
      });

      const createdGroup = await tx.poolingGroup.create({
        data: {
          rideId: ride.id,
          status: PoolingStatus.OPEN,
          maxPassengers: category === VehicleCategory.AUTO ? 2 : 3,
          currentPassengers: 1,
          totalFare: pooledFare,
          passengers: {
            create: {
              riderProfileId: riderProfile.id,
              pickupAddress: payload.pickupAddress.trim(),
              pickupLatitude: 12.9716,
              pickupLongitude: 77.5946,
              dropoffAddress: payload.dropoffAddress.trim(),
              dropoffLatitude: 12.9352,
              dropoffLongitude: 77.6245,
              fareShare: pooledFare,
              estimatedSavings: baseFare - pooledFare,
              order: 1,
            },
          },
        },
      });

      return createdGroup;
    });

    return { success: true, data: group };
  }

  async joinPool(poolingGroupId: string, userId: string) {
    const group = await this.prisma.poolingGroup.findUnique({
      where: { id: poolingGroupId },
      include: { ride: true, passengers: true },
    });
    if (!group) throw new NotFoundException("Pooling group not found");
    if (group.status !== PoolingStatus.OPEN || group.currentPassengers >= group.maxPassengers) {
      throw new BadRequestException("This pooling group is already full or closed");
    }

    let riderProfile = await this.prisma.riderProfile.findUnique({ where: { userId } });
    if (!riderProfile) {
      riderProfile = await this.prisma.riderProfile.create({ data: { userId } });
    }

    const alreadyJoined = group.passengers.some((p) => p.riderProfileId === riderProfile.id);
    if (alreadyJoined) {
      throw new BadRequestException("You have already joined this pool");
    }

    const soloFare = group.ride.baseFare || 150;
    const fareShare = Math.round(soloFare * 0.7);
    const savings = Math.max(0, soloFare - fareShare);
    const nextCount = group.currentPassengers + 1;

    await this.prisma.$transaction(async (tx) => {
      await tx.poolingPassenger.create({
        data: {
          poolingGroupId: group.id,
          riderProfileId: riderProfile.id,
          pickupAddress: group.ride.pickupAddress,
          pickupLatitude: group.ride.pickupLatitude,
          pickupLongitude: group.ride.pickupLongitude,
          dropoffAddress: group.ride.dropoffAddress,
          dropoffLatitude: group.ride.dropoffLatitude,
          dropoffLongitude: group.ride.dropoffLongitude,
          fareShare,
          estimatedSavings: savings,
          order: nextCount,
        },
      });

      await tx.poolingGroup.update({
        where: { id: group.id },
        data: {
          currentPassengers: nextCount,
          status: nextCount >= group.maxPassengers ? PoolingStatus.FULL : PoolingStatus.OPEN,
        },
      });

      await tx.notification.create({
        data: {
          userId,
          type: NotificationType.RIDE_UPDATE,
          title: "Joined Ride Pool",
          message: `You joined pool ${group.ride.pickupAddress} → ${group.ride.dropoffAddress} at ₹${fareShare}.`,
        },
      });
    });

    return {
      success: true,
      message: "Joined pooling group",
      data: {
        poolingGroupId: group.id,
        assignedSeatOrder: nextCount,
        fareShare,
        savings,
      },
    };
  }
}
