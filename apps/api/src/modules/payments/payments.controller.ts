import { Controller, Post, Body, Headers, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { PaymentsService } from "./payments.service";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";
import { PaymentMethod, UserRole } from "@getryde/shared";

@ApiTags("Payments")
@Controller("payments")
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post("create-order")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create or record a ride payment for the authenticated rider" })
  async createOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body("rideId") rideId: string,
    @Body("amount") amount: number,
    @Body("method") method?: PaymentMethod
  ) {
    return this.paymentsService.createOrder(rideId, Number(amount), user.id, method);
  }

  @Post("verify")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Verify payment signature and capture payment" })
  async verifyPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body("orderId") orderId: string,
    @Body("paymentId") paymentId: string,
    @Body("signature") signature: string
  ) {
    return this.paymentsService.verifyPayment(orderId, paymentId, signature, user.id);
  }

  @Post("refund")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Trigger refund (admin only)" })
  async refund(
    @CurrentUser() user: AuthenticatedUser,
    @Body("paymentId") paymentId: string,
    @Body("amount") amount: number,
    @Body("reason") reason: string
  ) {
    return this.paymentsService.processRefund(paymentId, Number(amount), reason, user.role);
  }

  @Post("webhook")
  @ApiOperation({ summary: "Razorpay webhook endpoint" })
  async webhook(
    @Body() body: any,
    @Headers("x-razorpay-signature") signature: string
  ) {
    return this.paymentsService.handleWebhook(body, signature);
  }
}
