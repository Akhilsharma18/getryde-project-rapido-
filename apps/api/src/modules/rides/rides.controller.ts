import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { RidesService } from "./rides.service";
import {
  CreateRideDto,
  UpdateRideStatusDto,
  RateRideDto,
  SendRideMessageDto,
} from "./dto/rides.dto";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";
import { UserRole, VehicleCategory } from "@getryde/shared";

@ApiTags("Rides")
@Controller("rides")
export class RidesController {
  constructor(private readonly ridesService: RidesService) {}

  @Get("nearby-drivers")
  @ApiOperation({ summary: "Get actual online verified drivers count" })
  async getNearbyDrivers(@Query("category") category?: VehicleCategory) {
    return this.ridesService.getNearbyDrivers(category);
  }

  @Get("estimate")
  @ApiOperation({ summary: "Compute transparent fare estimates from live pricing rules" })
  async estimate(
    @Query("pickupLat") pickupLat?: string,
    @Query("pickupLon") pickupLon?: string,
    @Query("dropoffLat") dropoffLat?: string,
    @Query("dropoffLon") dropoffLon?: string
  ) {
    return this.ridesService.estimateFares(
      pickupLat ? Number(pickupLat) : undefined,
      pickupLon ? Number(pickupLon) : undefined,
      dropoffLat ? Number(dropoffLat) : undefined,
      dropoffLon ? Number(dropoffLon) : undefined
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.RIDER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create a new ride request scoped to the authenticated rider" })
  async createRide(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRideDto
  ) {
    return this.ridesService.createRide(user.id, dto);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Retrieve ride details (enforces ride participant authorization)" })
  async getRide(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.ridesService.getRideDetails(id, user);
  }

  @Post(":id/accept")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DRIVER, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Accept and claim an open ride request as authenticated driver" })
  async acceptRide(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.ridesService.acceptRideAsDriver(id, user.id);
  }

  @Patch(":id/status")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update ride status with state machine & participant checks" })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateRideStatusDto
  ) {
    return this.ridesService.updateRideStatus(id, dto, user);
  }

  @Post(":id/rate")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.RIDER, UserRole.ADMIN)
  @ApiBearerAuth()
  async rateRide(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: RateRideDto
  ) {
    return this.ridesService.rateRide(id, user.id, dto);
  }

  @Get(":id/messages")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async getMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.ridesService.getMessages(id, user.id, user.role);
  }

  @Post(":id/messages")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: SendRideMessageDto
  ) {
    return this.ridesService.sendMessage(id, user.id, user.role, dto.content);
  }
}
