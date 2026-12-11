import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import { EventsGateway } from "@/gateways/events.gateway";
import { SubmitOfferDto, RespondOfferDto } from "./dto/offers.dto";
import { OfferStatus, RideStatus, SOCKET_EVENTS, UserRole } from "@getryde/shared";

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway
  ) {}

  async submitOffer(dto: SubmitOfferDto, userId: string, role: string) {
    const ride = await this.prisma.ride.findUnique({ where: { id: dto.rideId } });
    if (!ride) throw new NotFoundException("Ride not found");

    const isRider = ride.riderId === userId;
    const isDriver = role === UserRole.DRIVER;
    if (!isRider && !isDriver && role !== UserRole.ADMIN && role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException("Not authorized to submit an offer for this ride");
    }

    const baseFare = ride.baseFare || ride.suggestedFare || 100;
    if (dto.amount < Math.round(baseFare * 0.7) || dto.amount > Math.round(baseFare * 1.5)) {
      throw new BadRequestException("Offer amount is outside allowable bounds");
    }

    const expiresAt = new Date(Date.now() + 120 * 1000);
    const offer = await this.prisma.rideOffer.create({
      data: {
        rideId: dto.rideId,
        driverId: isDriver ? userId : null,
        amount: dto.amount,
        offeredBy: isDriver ? UserRole.DRIVER : UserRole.RIDER,
        status: OfferStatus.PENDING,
        expiresAt,
        history: {
          create: {
            amount: dto.amount,
            offeredBy: isDriver ? UserRole.DRIVER : UserRole.RIDER,
            status: OfferStatus.PENDING,
          },
        },
      },
    });

    this.eventsGateway.server?.emit(SOCKET_EVENTS.RIDE_OFFER_RECEIVED, {
      offerId: offer.id,
      rideId: dto.rideId,
      amount: dto.amount,
      offeredBy: offer.offeredBy,
      expiresAt,
    });

    return { success: true, data: offer };
  }

  async respondToOffer(dto: RespondOfferDto, responderId: string, role: string) {
    const offer = await this.prisma.rideOffer.findUnique({
      where: { id: dto.offerId },
      include: { ride: true },
    });
    if (!offer) throw new NotFoundException("Offer not found");

    const isRider = offer.ride.riderId === responderId;
    const isDriver = role === UserRole.DRIVER;
    if (!isRider && !isDriver && role !== UserRole.ADMIN && role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException("Not authorized to respond to this offer");
    }

    if (dto.action === OfferStatus.COUNTERED) {
      if (!dto.counterAmount) {
        throw new BadRequestException("Counter amount is required");
      }

      const updated = await this.prisma.rideOffer.update({
        where: { id: offer.id },
        data: {
          amount: dto.counterAmount,
          driverId: isDriver ? responderId : offer.driverId,
          status: OfferStatus.COUNTERED,
          respondedAt: new Date(),
          history: {
            create: {
              amount: dto.counterAmount,
              offeredBy: isDriver ? UserRole.DRIVER : UserRole.RIDER,
              status: OfferStatus.COUNTERED,
            },
          },
        },
      });

      this.eventsGateway.server?.emit(SOCKET_EVENTS.RIDE_OFFER_COUNTERED, {
        offerId: offer.id,
        rideId: offer.rideId,
        counterAmount: dto.counterAmount,
        driverId: responderId,
      });

      return { success: true, data: updated };
    }

    const updated = await this.prisma.rideOffer.update({
      where: { id: offer.id },
      data: {
        status: dto.action,
        respondedAt: new Date(),
      },
    });

    if (dto.action === OfferStatus.ACCEPTED) {
      const agreedFare = offer.amount;
      const platformFee = Number((agreedFare * 0.15).toFixed(2));
      const driverEarning = Number((agreedFare - platformFee).toFixed(2));
      await this.prisma.ride.update({
        where: { id: offer.rideId },
        data: {
          finalFare: agreedFare,
          platformFee,
          driverEarning,
          status:
            offer.ride.status === RideStatus.OFFER_PENDING
              ? RideStatus.REQUESTED
              : offer.ride.status,
        },
      });
    }

    this.eventsGateway.server?.emit(
      dto.action === OfferStatus.ACCEPTED
        ? SOCKET_EVENTS.RIDE_OFFER_ACCEPTED
        : SOCKET_EVENTS.RIDE_OFFER_REJECTED,
      { offerId: offer.id, rideId: offer.rideId, responderId }
    );

    return { success: true, data: updated };
  }
}
