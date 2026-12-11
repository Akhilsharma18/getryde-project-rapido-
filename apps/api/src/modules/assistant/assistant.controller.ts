import { Controller, Get, Post, Delete, Body, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { AssistantService } from "./assistant.service";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "@/common/decorators/current-user.decorator";

@ApiTags("AI Ride Assistant")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("assistant")
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @Get("history")
  @ApiOperation({ summary: "Get authenticated user's assistant chat history" })
  async getHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.assistantService.getHistory(user.id);
  }

  @Post("chat")
  @ApiOperation({ summary: "Chat with AI Ride Assistant scoped to authenticated user" })
  async chat(
    @CurrentUser() user: AuthenticatedUser,
    @Body("query") query: string
  ) {
    return this.assistantService.processQuery(query || "", user.id);
  }

  @Delete("history")
  @ApiOperation({ summary: "Clear authenticated user's assistant chat history" })
  async clearHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.assistantService.clearHistory(user.id);
  }
}
