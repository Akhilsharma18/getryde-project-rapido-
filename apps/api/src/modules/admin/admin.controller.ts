import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { AdminService } from "./admin.service";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";
import { UserRole, UserStatus } from "@getryde/shared";

@ApiTags("Admin Management")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("stats")
  @ApiOperation({ summary: "Get live database platform metrics" })
  async getStats() {
    return this.adminService.getDashboardStats();
  }

  @Get("users")
  async getUsers() {
    return this.adminService.getUsers();
  }

  @Patch("users/:id/status")
  async updateUserStatus(
    @Param("id") id: string,
    @Body("status") status: UserStatus
  ) {
    return this.adminService.updateUserStatus(id, status);
  }

  @Get("drivers")
  async getDrivers() {
    return this.adminService.getDrivers();
  }

  @Post("drivers/:id/approve")
  async approveDriver(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string
  ) {
    return this.adminService.approveDriver(id, admin.id);
  }

  @Post("drivers/:id/reject")
  async rejectDriver(
    @Param("id") id: string,
    @Body("reason") reason?: string
  ) {
    return this.adminService.rejectDriver(id, reason);
  }

  @Get("rides")
  async getRides() {
    return this.adminService.getRides();
  }

  @Get("payments")
  async getPayments() {
    return this.adminService.getPayments();
  }

  @Get("pricing")
  async getPricing() {
    return this.adminService.getPricingRules();
  }

  @Post("pricing")
  async updatePricing(
    @Body("category") category: string,
    @Body("baseFare") baseFare: number,
    @Body("perKmRate") perKmRate: number,
    @Body("minimumFare") minimumFare?: number
  ) {
    return this.adminService.updatePricingRule(
      category,
      Number(baseFare),
      Number(perKmRate),
      minimumFare !== undefined ? Number(minimumFare) : undefined
    );
  }
}
