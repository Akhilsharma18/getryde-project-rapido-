import { Controller, Post, Body, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { OffersService } from "./offers.service";
import { SubmitOfferDto, RespondOfferDto } from "./dto/offers.dto";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";

@ApiTags("Offers & Negotiation")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("offers")
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Post()
  @ApiOperation({ summary: "Propose a fare offer on an owned/open ride" })
  async submitOffer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitOfferDto
  ) {
    return this.offersService.submitOffer(dto, user.id, user.role);
  }

  @Post("respond")
  @ApiOperation({ summary: "Accept, reject, or counter-offer a proposed fare" })
  async respond(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RespondOfferDto
  ) {
    return this.offersService.respondToOffer(dto, user.id, user.role);
  }
}
