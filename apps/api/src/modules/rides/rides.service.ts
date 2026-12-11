import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import { EventsGateway } from "@/gateways/events.gateway";
import { CreateRideDto, UpdateRideStatusDto, RateRideDto } from "./dto/rides.dto";
import {
  RideStatus,
  VALID_RIDE_TRANSITIONS,
  VehicleCategory,
  SOCKET_EVENTS,
  NotificationType,
  UserRole,
  DriverAvailability,
} from "@getryde/shared";

@Injectable()
export class RidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway
  ) {}

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = parseFloat((R * c).toFixed(2));
    return d > 0.5 ? d : 4.5;
  }

  async getPricingForCategory(category: VehicleCategory) {
    const rule = await this.prisma.pricingRule.findUnique({
      where: { vehicleCategory: category },
    });
    if (rule) return rule;
    if (category === VehicleCategory.BIKE) {
      return { baseFare: 30, perKmRate: 9, perMinuteRate: 1.5, minimumFare: 40 };
    }
    if (category === VehicleCategory.CAR) {
      return { baseFare: 80, perKmRate: 22, perMinuteRate: 3, minimumFare: 120 };
    }
    return { baseFare: 40, perKmRate: 15, perMinuteRate: 2, minimumFare: 60 };
  }

  async calculateFare(distanceKm: number, category: VehicleCategory, isPooling: boolean) {
    const rule = await this.getPricingForCategory(category);
    let total = Math.max(rule.minimumFare, rule.baseFare + distanceKm * rule.perKmRate);
    if (isPooling) total = total * 0.7;
    return Math.round(total);
  }

  async getNearbyDrivers(category?: VehicleCategory) {
    const onlineDrivers = await this.prisma.driverProfile.findMany({
      where: {
        availability: DriverAvailability.ONLINE,
        vehicles: category
          ? { some: { category, isActive: true } }
          : { some: { isActive: true } },
      },
      select: {
        id: true,
        currentLatitude: true,
        currentLongitude: true,
        avgRating: true,
        vehicles: {
          where: { isActive: true },
          select: { category: true, make: true, model: true },
        },
      },
    });

    return {
      success: true,
      data: {
        count: onlineDrivers.length,
        drivers: onlineDrivers,
      },
    };
  }

  async estimateFares(pLat = 12.9716, pLon = 77.5946, dLat = 12.9352, dLon = 77.6245) {
    const distanceKm = this.calculateDistance(pLat, pLon, dLat, dLon);
    const durationMins = Math.max(8, Math.round(distanceKm * 3.5));

    const [bikeFare, autoFare, carFare] = await Promise.all([
      this.calculateFare(distanceKm, VehicleCategory.BIKE, false),
      this.calculateFare(distanceKm, VehicleCategory.AUTO, false),
      this.calculateFare(distanceKm, VehicleCategory.CAR, false),
    ]);

    return {
      success: true,
      data: {
        distanceKm,
        durationMins,
        estimates: {
          BIKE: bikeFare,
          AUTO: autoFare,
          CAR: carFare,
        },
      },
    };
  }

  async createRide(riderId: string, dto: CreateRideDto) {
    const pLat = dto.pickupLatitude ?? 12.9716;
    const pLon = dto.pickupLongitude ?? 77.5946;
    const dLat = dto.dropoffLatitude ?? 12.9352;
    const dLon = dto.dropoffLongitude ?? 77.6245;

    const distanceKm = this.calculateDistance(pLat, pLon, dLat, dLon);
    const durationMins = Math.max(8, Math.round(distanceKm * 3.5));
    const calculatedFare = await this.calculateFare(
      distanceKm,
      dto.vehicleCategory,
      !!dto.isPooling
    );

    if (dto.proposedFare !== undefined) {
      const minAllowed = Math.round(calculatedFare * 0.7);
      const maxAllowed = Math.round(calculatedFare * 1.5);
      if (dto.proposedFare < minAllowed || dto.proposedFare > maxAllowed) {
        throw new BadRequestException(
          `Proposed fare must be between ₹${minAllowed} and ₹${maxAllowed}`
        );
      }
    }

    const finalFare = dto.proposedFare || calculatedFare;
    const platformFee = Number((finalFare * 0.15).toFixed(2));
    const driverEarning = Number((finalFare - platformFee).toFixed(2));
    const startOtp = Math.floor(1000 + Math.random() * 9000).toString();

    const ride = await this.prisma.ride.create({
      data: {
        riderId,
        vehicleCategory: dto.vehicleCategory,
        status: dto.proposedFare ? RideStatus.OFFER_PENDING : RideStatus.REQUESTED,
        pickupAddress: dto.pickupAddress.trim(),
        pickupLatitude: pLat,
        pickupLongitude: pLon,
        dropoffAddress: dto.dropoffAddress.trim(),
        dropoffLatitude: dLat,
        dropoffLongitude: dLon,
        estimatedDistance: distanceKm,
        estimatedDuration: durationMins,
        baseFare: calculatedFare,
        suggestedFare: calculatedFare,
        finalFare,
        platformFee,
        driverEarning,
        isPooling: !!dto.isPooling,
        isNegotiated: !!dto.proposedFare,
        startOtp,
        rideEvents: {
          create: {
            status: dto.proposedFare ? RideStatus.OFFER_PENDING : RideStatus.REQUESTED,
          },
        },
      },
      include: {
        rider: { select: { id: true, name: true, phone: true } },
      },
    });

    if (dto.proposedFare) {
      await this.prisma.rideOffer.create({
        data: {
          rideId: ride.id,
          amount: dto.proposedFare,
          offeredBy: UserRole.RIDER,
          expiresAt: new Date(Date.now() + 120 * 1000),
        },
      });
    }

    await this.prisma.notification.create({
      data: {
        userId: riderId,
        type: NotificationType.RIDE_UPDATE,
        title: "Ride Requested",
        message: `Your ${dto.vehicleCategory} request from ${dto.pickupAddress} to ${dto.dropoffAddress} has been created.`,
      },
    });

    this.eventsGateway.server?.emit(SOCKET_EVENTS.RIDE_REQUEST_NEW, {
      rideId: ride.id,
      pickupAddress: ride.pickupAddress,
      dropoffAddress: ride.dropoffAddress,
      distanceKm,
      fare: finalFare,
      driverPayout: driverEarning,
      vehicleCategory: dto.vehicleCategory,
    });

    return { success: true, data: ride };
  }

  async getRideDetails(rideId: string, user: { id: string; role: string }) {
    const ride = await this.prisma.ride.findUnique({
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
        offers: { orderBy: { createdAt: "desc" } },
        payments: true,
        messages: {
          include: { sender: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!ride) {
      throw new NotFoundException("Ride not found");
    }

    const isAdmin = user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN;
    const isParticipant = ride.riderId === user.id || ride.driverId === user.id;
    const isDriverViewingOpenRequest =
      user.role === UserRole.DRIVER &&
      !ride.driverId &&
      (ride.status === RideStatus.REQUESTED || ride.status === RideStatus.OFFER_PENDING);

    if (!isAdmin && !isParticipant && !isDriverViewingOpenRequest) {
      throw new ForbiddenException("You are not authorized to access this ride");
    }

    // Drivers only verify OTP when entered by rider; hide startOtp from other roles until rider shares it
    const safeRide =
      ride.riderId === user.id || isAdmin ? ride : { ...ride, startOtp: undefined };

    return { success: true, data: safeRide };
  }

  async acceptRideAsDriver(rideId: string, driverUserId: string) {
    const ride = await this.prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundException("Ride not found");

    if (ride.riderId === driverUserId) {
      throw new BadRequestException("Cannot accept your own ride request");
    }

    if (
      ride.driverId ||
      (ride.status !== RideStatus.REQUESTED && ride.status !== RideStatus.OFFER_PENDING)
    ) {
      throw new BadRequestException("Ride is no longer available for acceptance");
    }

    const driverProfile = await this.prisma.driverProfile.findUnique({
      where: { userId: driverUserId },
      include: { vehicles: true, user: { select: { id: true, name: true, phone: true } } },
    });

    if (!driverProfile) {
      throw new BadRequestException("Driver profile not initialized");
    }

    const vehicle =
      driverProfile.vehicles.find((v) => v.isActive) || driverProfile.vehicles[0];
    if (!vehicle) {
      throw new BadRequestException("Please register a vehicle before accepting rides");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const assigned = await tx.ride.update({
        where: { id: rideId },
        data: {
          driverId: driverUserId,
          vehicleId: vehicle.id,
          status: RideStatus.DRIVER_ASSIGNED,
          assignedAt: new Date(),
          rideEvents: { create: { status: RideStatus.DRIVER_ASSIGNED } },
        },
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
        },
      });

      await tx.driverProfile.update({
        where: { id: driverProfile.id },
        data: { availability: DriverAvailability.ON_TRIP },
      });

      await tx.notification.create({
        data: {
          userId: ride.riderId,
          type: NotificationType.RIDE_UPDATE,
          title: "Driver Assigned",
          message: `${driverProfile.user.name || "Your driver"} accepted your ride (${vehicle.make} ${vehicle.model} • ${vehicle.plateNumber}).`,
        },
      });

      return assigned;
    });

    this.eventsGateway.emitDriverAssigned(rideId, {
      rideId,
      driver: updated.driver,
      vehicle: updated.vehicle,
    });

    return { success: true, data: updated };
  }

  async updateRideStatus(
    rideId: string,
    dto: UpdateRideStatusDto,
    user: { id: string; role: string }
  ) {
    const ride = await this.prisma.ride.findUnique({
      where: { id: rideId },
      include: { driver: { include: { driverProfile: true } } },
    });
    if (!ride) throw new NotFoundException("Ride not found");

    const isAdmin = user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN;
    const isRider = ride.riderId === user.id;
    const isAssignedDriver = ride.driverId === user.id;

    if (!isAdmin && !isRider && !isAssignedDriver) {
      throw new ForbiddenException("You are not authorized to modify this ride");
    }

    const allowedNext = VALID_RIDE_TRANSITIONS[ride.status as RideStatus] || [];
    if (!allowedNext.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid transition from ${ride.status} to ${dto.status}`
      );
    }

    if (isRider && !isAdmin) {
      if (dto.status !== RideStatus.CANCELLED) {
        throw new ForbiddenException("Riders can only cancel a ride");
      }
      if (ride.status === RideStatus.TRIP_STARTED || ride.status === RideStatus.TRIP_COMPLETED) {
        throw new BadRequestException("Cannot cancel a trip that is already in progress");
      }
    }

    if (
      dto.status === RideStatus.TRIP_STARTED &&
      ride.startOtp &&
      !isAdmin
    ) {
      if (!dto.otp || dto.otp.trim() !== ride.startOtp) {
        throw new BadRequestException("Incorrect 4-digit ride start OTP");
      }
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const patchData: any = {
        status: dto.status,
        rideEvents: { create: { status: dto.status } },
      };

      if (dto.status === RideStatus.DRIVER_ARRIVED) patchData.arrivedAt = now;
      if (dto.status === RideStatus.TRIP_STARTED) patchData.startedAt = now;
      if (dto.status === RideStatus.CANCELLED) {
        patchData.cancelledAt = now;
        patchData.cancelledBy = user.id;
        patchData.cancellationReason = dto.cancellationReason || null;
      }
      if (dto.status === RideStatus.TRIP_COMPLETED) {
        patchData.completedAt = now;
      }

      const savedRide = await tx.ride.update({
        where: { id: rideId },
        data: patchData,
        include: {
          rider: { select: { id: true, name: true, phone: true } },
          driver: { select: { id: true, name: true, phone: true } },
          vehicle: true,
        },
      });

      if (dto.status === RideStatus.TRIP_COMPLETED) {
        const finalFare = savedRide.finalFare || savedRide.suggestedFare || 0;
        const platformFee = savedRide.platformFee ?? Number((finalFare * 0.15).toFixed(2));
        const netAmount = savedRide.driverEarning ?? Number((finalFare - platformFee).toFixed(2));

        await tx.riderProfile.updateMany({
          where: { userId: savedRide.riderId },
          data: {
            totalRides: { increment: 1 },
            totalSpent: { increment: finalFare },
          },
        });

        if (ride.driver?.driverProfile) {
          await tx.driverProfile.update({
            where: { id: ride.driver.driverProfile.id },
            data: {
              totalRides: { increment: 1 },
              totalEarnings: { increment: netAmount },
              availability: DriverAvailability.ONLINE,
            },
          });

          await tx.earning.create({
            data: {
              driverProfileId: ride.driver.driverProfile.id,
              rideId: savedRide.id,
              amount: finalFare,
              platformFee,
              netAmount,
              payoutStatus: "AVAILABLE",
              description: `${savedRide.pickupAddress} → ${savedRide.dropoffAddress}`,
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: savedRide.riderId,
            type: NotificationType.RIDE_UPDATE,
            title: "Trip Completed",
            message: `Trip completed! Total fare: ₹${finalFare}. Please complete payment if pending.`,
          },
        });
      }

      if (dto.status === RideStatus.CANCELLED && ride.driver?.driverProfile) {
        await tx.driverProfile.update({
          where: { id: ride.driver.driverProfile.id },
          data: { availability: DriverAvailability.ONLINE },
        });
      }

      return savedRide;
    });

    this.eventsGateway.emitRideStatusChange(rideId, SOCKET_EVENTS.RIDE_COMPLETED, updated);
    return { success: true, data: updated };
  }

  async rateRide(rideId: string, raterId: string, dto: RateRideDto) {
    const ride = await this.prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundException("Ride not found");
    if (ride.riderId !== raterId) {
      throw new ForbiddenException("Only the passenger of this ride can submit a rating");
    }
    if (!ride.driverId) {
      throw new BadRequestException("No driver was assigned to this ride");
    }

    await this.prisma.rating.upsert({
      where: { rideId_raterId: { rideId, raterId } },
      update: { score: dto.score },
      create: {
        rideId,
        raterId,
        ratedId: ride.driverId,
        score: dto.score,
      },
    });

    if (dto.comment?.trim()) {
      await this.prisma.review.upsert({
        where: { rideId_reviewerId: { rideId, reviewerId: raterId } },
        update: { content: dto.comment.trim() },
        create: {
          rideId,
          reviewerId: raterId,
          reviewedId: ride.driverId,
          content: dto.comment.trim(),
        },
      });
    }

    const driverRatings = await this.prisma.rating.findMany({
      where: { ratedId: ride.driverId },
      select: { score: true },
    });
    const avg =
      driverRatings.reduce((acc, r) => acc + r.score, 0) / Math.max(1, driverRatings.length);

    await this.prisma.driverProfile.updateMany({
      where: { userId: ride.driverId },
      data: { avgRating: Number(avg.toFixed(2)) },
    });

    return { success: true, message: "Rating submitted" };
  }

  async getMessages(rideId: string, userId: string, role: string) {
    const ride = await this.prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundException("Ride not found");

    const isAdmin = role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
    if (!isAdmin && ride.riderId !== userId && ride.driverId !== userId) {
      throw new ForbiddenException("You are not authorized to view messages for this ride");
    }

    const messages = await this.prisma.rideMessage.findMany({
      where: { rideId },
      include: { sender: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: "asc" },
    });

    return { success: true, data: messages };
  }

  async sendMessage(rideId: string, userId: string, role: string, content: string) {
    const ride = await this.prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundException("Ride not found");

    const isAdmin = role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
    if (!isAdmin && ride.riderId !== userId && ride.driverId !== userId) {
      throw new ForbiddenException("You are not authorized to send messages for this ride");
    }

    const msg = await this.prisma.rideMessage.create({
      data: {
        rideId,
        senderId: userId,
        content: content.trim(),
      },
      include: { sender: { select: { id: true, name: true, role: true } } },
    });

    return { success: true, data: msg };
  }
}
