import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsEnum,
  Min,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { VehicleCategory } from "@getryde/shared";

export class CreateSavedLocationDto {
  @ApiProperty({ example: "Home" })
  @IsString()
  @IsNotEmpty()
  label: string;

  @ApiProperty({ example: "Sector 2, Main Street" })
  @IsString()
  @IsNotEmpty()
  address: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  longitude?: number;
}

export class CreateEmergencyContactDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  relation?: string;
}

export class CreateScheduledRideDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  pickupAddress: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  dropoffAddress: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  pickupLatitude?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  pickupLongitude?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  dropoffLatitude?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  dropoffLongitude?: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  scheduledAt: string;

  @ApiProperty({ enum: VehicleCategory })
  @IsEnum(VehicleCategory)
  vehicleCategory: VehicleCategory;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class WalletTopupDto {
  @ApiProperty({ example: 500 })
  @IsNumber()
  @Min(10)
  amount: number;
}
