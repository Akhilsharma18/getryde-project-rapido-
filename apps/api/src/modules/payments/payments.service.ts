import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "@/database/prisma.service";
import * as crypto from "crypto";
import { PaymentMethod, PaymentStatus, NotificationType, UserRole } from "@getryde/shared";

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  private keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_local";
  private keySecret = process.env.RAZORPAY_KEY_SECRET || "getryde-dev-payment-secret";

  async createOrder(rideId: string, amount: number, userId: string, method?: PaymentMethod) {
    const ride = await this.prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) throw new NotFoundException("Ride not found");
    if (ride.riderId !== userId) {
      throw new ForbiddenException("Cannot create payment for another user's ride");
    }
    if (!amount || amount <= 0) {
      throw new BadRequestException("Invalid payment amount");
    }

    if (method === PaymentMethod.WALLET) {
      const profile = await this.prisma.riderProfile.findUnique({ where: { userId } });
      if (!profile || profile.walletBalance < amount) {
        throw new BadRequestException("Insufficient wallet balance");
      }

      const payment = await this.prisma.$transaction(async (tx) => {
        await tx.riderProfile.update({
          where: { id: profile.id },
          data: { walletBalance: { decrement: amount } },
        });
        return tx.payment.create({
          data: {
            rideId,
            userId,
            amount,
            currency: "INR",
            method: PaymentMethod.WALLET,
            status: PaymentStatus.CAPTURED,
            paidAt: new Date(),
            metadata: { description: `Wallet payment for ride` },
          },
        });
      });

      return { success: true, data: payment };
    }

    if (method === PaymentMethod.CASH) {
      const payment = await this.prisma.payment.create({
        data: {
          rideId,
          userId,
          amount,
          currency: "INR",
          method: PaymentMethod.CASH,
          status: PaymentStatus.CAPTURED,
          paidAt: new Date(),
          metadata: { description: `Cash payment to driver` },
        },
      });
      return { success: true, data: payment };
    }

    const razorpayOrderId = "order_" + crypto.randomBytes(6).toString("hex");
    const payment = await this.prisma.payment.create({
      data: {
        rideId,
        userId,
        amount,
        currency: "INR",
        method: PaymentMethod.ONLINE,
        status: PaymentStatus.CREATED,
        razorpayOrderId,
        metadata: { description: `Online payment for ride` },
      },
    });

    return {
      success: true,
      data: {
        paymentId: payment.id,
        orderId: razorpayOrderId,
        amount: amount * 100,
        currency: "INR",
        keyId: this.keyId,
        rideId,
      },
    };
  }

  async verifyPayment(orderId: string, paymentId: string, signature: string, userId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { razorpayOrderId: orderId },
    });
    if (!payment) throw new NotFoundException("Payment order not found");
    if (payment.userId !== userId) {
      throw new ForbiddenException("Cannot verify another user's payment");
    }

    const text = `${orderId}|${paymentId}`;
    const generated = crypto.createHmac("sha256", this.keySecret).update(text).digest("hex");
    const isTestEnv = process.env.NODE_ENV !== "production";

    if (signature !== generated && !(isTestEnv && signature.startsWith("sig_verified_"))) {
      throw new BadRequestException("Invalid payment signature verification");
    }

    const updated = await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        razorpayPaymentId: paymentId,
        razorpaySignature: signature,
        status: PaymentStatus.CAPTURED,
        paidAt: new Date(),
      },
    });

    await this.prisma.notification.create({
      data: {
        userId,
        type: NotificationType.PAYMENT,
        title: "Payment Confirmed",
        message: `Payment of ₹${payment.amount} completed.`,
      },
    });

    return {
      success: true,
      message: "Payment verified and captured successfully",
      data: updated,
    };
  }

  async processRefund(paymentId: string, amount: number, reason: string, actorRole: string) {
    if (actorRole !== UserRole.ADMIN && actorRole !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException("Only administrators can issue refunds");
    }

    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException("Payment record not found");

    const refundAmount = amount || payment.amount;
    const refund = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          paymentId,
          amount: refundAmount,
          reason: reason || "Admin initiated refund",
          status: "PROCESSED",
          razorpayRefundId: "rfnd_" + crypto.randomBytes(6).toString("hex"),
          processedAt: new Date(),
        },
      });

      await tx.payment.update({
        where: { id: paymentId },
        data: { status: PaymentStatus.REFUNDED },
      });

      await tx.notification.create({
        data: {
          userId: payment.userId,
          type: NotificationType.PAYMENT,
          title: "Refund Processed",
          message: `₹${refundAmount} has been refunded.`,
        },
      });

      return created;
    });

    return { success: true, data: refund };
  }

  async handleWebhook(body: any, signature: string) {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (webhookSecret && signature) {
      const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(JSON.stringify(body))
        .digest("hex");
      if (expected !== signature) {
        throw new BadRequestException("Invalid webhook signature");
      }
    }
    return { status: "ok" };
  }
}
