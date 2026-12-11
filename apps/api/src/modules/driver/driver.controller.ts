import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { DriverService } from "./driver.service";
import {
  UpdateAvailabilityDto,
  UpsertVehicleDto,
  SubmitDocumentDto,
  RequestPayoutDto,
} from "./dto/driver.dto";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";
import { UserRole } from "@getryde/shared";

@ApiTags("Driver Portal")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DRIVER, UserRole.ADMIN)
@Controller("driver")
export class DriverController {
  constructor(private readonly driverService: DriverService) {}

  @Get("dashboard")
  @ApiOperation({ summary: "Get authenticated driver dashboard metrics and state" })
  async getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getDashboard(user.id);
  }

  @Patch("availability")
  async updateAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateAvailabilityDto
  ) {
    return this.driverService.updateAvailability(user.id, dto);
  }

  @Get("requests")
  async getOpenRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getOpenRequests(user.id);
  }

  @Get("active-ride")
  async getActiveRide(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getActiveRide(user.id);
  }

  @Get("earnings")
  async getEarnings(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getEarnings(user.id);
  }

  @Post("payouts")
  async requestPayout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestPayoutDto
  ) {
    return this.driverService.requestPayout(user.id, dto.accountLabel);
  }

  @Get("history")
  async getHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getHistory(user.id);
  }

  @Get("vehicle")
  async getVehicle(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getVehicle(user.id);
  }

  @Post("vehicle")
  async upsertVehicle(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertVehicleDto
  ) {
    return this.driverService.upsertVehicle(user.id, dto);
  }

  @Get("documents")
  async getDocuments(@CurrentUser() user: AuthenticatedUser) {
    return this.driverService.getDocuments(user.id);
  }

  @Post("documents")
  async submitDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitDocumentDto
  ) {
    return this.driverService.submitDocument(user.id, dto);
  }
}
