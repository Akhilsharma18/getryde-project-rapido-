import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { RiderService } from "./rider.service";
import {
  CreateSavedLocationDto,
  CreateEmergencyContactDto,
  CreateScheduledRideDto,
  WalletTopupDto,
} from "./dto/rider.dto";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";
import { UserRole } from "@getryde/shared";

@ApiTags("Rider Portal")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.RIDER, UserRole.ADMIN)
@Controller("rider")
export class RiderController {
  constructor(private readonly riderService: RiderService) {}

  @Get("dashboard")
  @ApiOperation({ summary: "Get authenticated rider dashboard data" })
  async getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.getDashboard(user.id);
  }

  @Get("rides")
  @ApiOperation({ summary: "List rides belonging to the authenticated rider" })
  async getRides(
    @CurrentUser() user: AuthenticatedUser,
    @Query("status") status?: string,
    @Query("search") search?: string
  ) {
    return this.riderService.getRides(user.id, status, search);
  }

  @Get("saved-locations")
  async getSavedLocations(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.getSavedLocations(user.id);
  }

  @Post("saved-locations")
  async addSavedLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSavedLocationDto
  ) {
    return this.riderService.addSavedLocation(user.id, dto);
  }

  @Delete("saved-locations/:id")
  async deleteSavedLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.riderService.deleteSavedLocation(user.id, id);
  }

  @Get("emergency-contacts")
  async getEmergencyContacts(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.getEmergencyContacts(user.id);
  }

  @Post("emergency-contacts")
  async addEmergencyContact(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEmergencyContactDto
  ) {
    return this.riderService.addEmergencyContact(user.id, dto);
  }

  @Delete("emergency-contacts/:id")
  async deleteEmergencyContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.riderService.deleteEmergencyContact(user.id, id);
  }

  @Get("scheduled")
  async getScheduledRides(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.getScheduledRides(user.id);
  }

  @Post("scheduled")
  async createScheduledRide(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateScheduledRideDto
  ) {
    return this.riderService.createScheduledRide(user.id, dto);
  }

  @Delete("scheduled/:id")
  async cancelScheduledRide(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.riderService.cancelScheduledRide(user.id, id);
  }

  @Get("payments")
  async getPayments(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.getPayments(user.id);
  }

  @Post("wallet/topup")
  async topupWallet(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: WalletTopupDto
  ) {
    return this.riderService.topupWallet(user.id, dto.amount);
  }

  @Get("notifications")
  async getNotifications(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.getNotifications(user.id);
  }

  @Patch("notifications/:id/read")
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.riderService.markNotificationRead(user.id, id);
  }

  @Patch("notifications/read-all")
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.riderService.markAllNotificationsRead(user.id);
  }
}
