import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { VehicleCategory, RideStatus } from "@getryde/shared";

export class CreateRideDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  pickupAddress: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  pickupLatitude?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  pickupLongitude?: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  dropoffAddress: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  dropoffLatitude?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  dropoffLongitude?: number;

  @ApiProperty({ enum: VehicleCategory, default: VehicleCategory.AUTO })
  @IsEnum(VehicleCategory)
  vehicleCategory: VehicleCategory;

  @ApiProperty({ default: false })
  @IsBoolean()
  @IsOptional()
  isPooling?: boolean;

  @ApiProperty({ required: false })
  @IsNumber()
  @IsOptional()
  @Min(10)
  proposedFare?: number;
}

export class UpdateRideStatusDto {
  @ApiProperty({ enum: RideStatus })
  @IsEnum(RideStatus)
  status: RideStatus;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  cancellationReason?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  otp?: string;
}

export class RateRideDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  score: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class SendRideMessageDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  content: string;
}
