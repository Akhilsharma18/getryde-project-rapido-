import { IsString, IsNotEmpty, IsNumber, IsEnum, IsOptional } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { OfferStatus } from "@getryde/shared";

export class SubmitOfferDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  rideId: string;

  @ApiProperty()
  @IsNumber()
  amount: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  offeredBy?: string;
}

export class RespondOfferDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  offerId: string;

  @ApiProperty({ enum: OfferStatus })
  @IsEnum(OfferStatus)
  action: OfferStatus;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  counterAmount?: number;
}
