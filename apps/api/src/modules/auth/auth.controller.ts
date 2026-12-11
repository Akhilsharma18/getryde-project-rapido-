import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import {
  SendOtpDto,
  VerifyOtpDto,
  RegisterUserDto,
  LoginDto,
  UpdateProfileDto,
} from "./dto/auth.dto";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  @ApiOperation({ summary: "Register new user account (Rider or Driver)" })
  async register(@Body() dto: RegisterUserDto) {
    return this.authService.register(dto);
  }

  @Post("login")
  @ApiOperation({ summary: "Sign in with mobile/email and password" })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post("logout")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Revoke current session refresh token" })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body("refreshToken") refreshToken?: string
  ) {
    return this.authService.logout(user.id, refreshToken);
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Fetch authenticated user profile" })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }

  @Patch("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update authenticated user profile" })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto
  ) {
    return this.authService.updateMe(user.id, dto);
  }

  @Post("send-otp")
  @ApiOperation({ summary: "Send OTP to registered mobile number" })
  async sendOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendOtp(dto);
  }

  @Post("verify-otp")
  @ApiOperation({ summary: "Verify OTP and obtain JWT tokens" })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Post("refresh")
  @ApiOperation({ summary: "Refresh expired access token" })
  async refreshTokens(@Body("refreshToken") token: string) {
    return this.authService.refreshTokens(token);
  }
}
