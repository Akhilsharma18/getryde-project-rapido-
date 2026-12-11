import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import { VehicleCategory } from "@getryde/shared";

@Injectable()
export class AssistantService {
  constructor(private readonly prisma: PrismaService) {}

  async getHistory(userId: string) {
    const messages = await this.prisma.assistantMessage.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    return { success: true, data: messages };
  }

  async clearHistory(userId: string) {
    await this.prisma.assistantMessage.deleteMany({ where: { userId } });
    return { success: true };
  }

  async getLivePricing() {
    const rules = await this.prisma.pricingRule.findMany({
      where: { isActive: true },
    });

    const getFareFor = (cat: VehicleCategory, distKm: number) => {
      const rule = rules.find((r) => r.vehicleCategory === cat);
      if (rule) {
        return Math.round(Math.max(rule.minimumFare, rule.baseFare + distKm * rule.perKmRate));
      }
      if (cat === VehicleCategory.BIKE) return Math.round(30 + distKm * 9);
      if (cat === VehicleCategory.CAR) return Math.round(80 + distKm * 22);
      return Math.round(40 + distKm * 15);
    };

    const sampleKm = 6;
    return {
      distanceKm: sampleKm,
      fares: [
        { vehicle: VehicleCategory.BIKE, fare: getFareFor(VehicleCategory.BIKE, sampleKm), durationMins: 16 },
        { vehicle: VehicleCategory.AUTO, fare: getFareFor(VehicleCategory.AUTO, sampleKm), durationMins: 22 },
        { vehicle: VehicleCategory.CAR, fare: getFareFor(VehicleCategory.CAR, sampleKm), durationMins: 25 },
      ],
    };
  }

  async processQuery(query: string, userId: string) {
    const trimmed = (query || "").trim();
    const lower = trimmed.toLowerCase();

    if (trimmed) {
      await this.prisma.assistantMessage.create({
        data: { userId, sender: "user", text: trimmed },
      });
    }

    let reply = "";
    let actionCard: any = null;

    if (lower.includes("last trip") || lower.includes("history") || lower.includes("my ride")) {
      const lastRide = await this.prisma.ride.findFirst({
        where: { riderId: userId },
        include: { driver: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      });

      if (!lastRide) {
        reply =
          "You have not booked any rides on your account yet. Tell me your pickup and drop-off addresses whenever you are ready to book your first trip!";
      } else {
        const fare = lastRide.finalFare || lastRide.suggestedFare || 0;
        const driverPart = lastRide.driver?.name ? ` Driver: ${lastRide.driver.name}.` : "";
        reply = `Your most recent ride (${lastRide.status}): ${lastRide.vehicleCategory} from ${lastRide.pickupAddress} to ${lastRide.dropoffAddress}. Fare: ₹${fare}.${driverPart}`;
        actionCard = { type: "HISTORY", data: { id: lastRide.id, fare: `₹${fare}` } };
      }
    } else if (lower.includes("pool") || lower.includes("pooling") || lower.includes("share")) {
      const openPools = await this.prisma.poolingGroup.count({ where: { status: "OPEN" } });
      reply =
        `GETRYDE Smart Pooling pairs verified co-passengers along matching corridors so you save ~30% on fares. ` +
        (openPools > 0
          ? `There ${openPools === 1 ? "is" : "are"} currently ${openPools} open pooling corridor(s) available.`
          : `There are no open pools at the moment, so you can create a new pool from the Pooling page.`);
    } else if (lower.includes("fare") || lower.includes("price") || lower.includes("cheaper") || lower.includes("rate")) {
      const liveData = await this.getLivePricing();
      const bike = liveData.fares.find((f) => f.vehicle === VehicleCategory.BIKE)!;
      const auto = liveData.fares.find((f) => f.vehicle === VehicleCategory.AUTO)!;
      const car = liveData.fares.find((f) => f.vehicle === VehicleCategory.CAR)!;
      reply =
        `Based on active platform pricing rules (sample ${liveData.distanceKm} km trip):\n\n` +
        `• Bike: ~₹${bike.fare} (~${bike.durationMins} mins) — Lowest cost\n` +
        `• Auto: ~₹${auto.fare} (~${auto.durationMins} mins)\n` +
        `• Car: ~₹${car.fare} (~${car.durationMins} mins)\n\n` +
        `Bike is the cheapest option. Ready to head to the booking console?`;
      actionCard = {
        type: "ESTIMATE",
        data: { cheapest: `Bike (~₹${bike.fare})` },
      };
    } else if (lower.includes("book")) {
      reply = "I can open the booking console for you so you can enter your exact pickup and destination.";
      actionCard = {
        type: "CONFIRM_BOOKING",
        data: { vehicle: "BIKE" },
      };
    } else {
      reply =
        "I can help you check current Bike, Auto, and Car pricing rules, inspect your own trip history, or explain Smart Ride Pooling. What would you like to check?";
    }

    const savedReply = await this.prisma.assistantMessage.create({
      data: {
        userId,
        sender: "assistant",
        text: reply,
        actionCard: actionCard || undefined,
      },
    });

    return {
      success: true,
      data: savedReply,
      reply,
      actionCard,
    };
  }
}
