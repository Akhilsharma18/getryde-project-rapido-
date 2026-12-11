import { Controller, Get, Post, Param, Body, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { PoolingService } from "./pooling.service";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";
import { UserRole, VehicleCategory } from "@getryde/shared";

@ApiTags("Smart Pooling")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.RIDER, UserRole.ADMIN)
@Controller("pooling")
export class PoolingController {
  constructor(private readonly poolingService: PoolingService) {}

  @Get("search")
  @ApiOperation({ summary: "Find open pooling groups in the database" })
  async search() {
    return this.poolingService.findCompatiblePools();
  }

  @Post("create")
  @ApiOperation({ summary: "Create a new open pooling group for the authenticated rider" })
  async createPool(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      pickupAddress: string;
      dropoffAddress: string;
      vehicleCategory?: VehicleCategory;
    }
  ) {
    return this.poolingService.createPool(user.id, body);
  }

  @Post(":id/join")
  @ApiOperation({ summary: "Join an active ride pool as authenticated rider" })
  async joinPool(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.poolingService.joinPool(id, user.id);
  }
}
