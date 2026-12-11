import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsEmail,
  MinLength,
  MaxLength,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { UserRole, VehicleCategory } from "@getryde/shared";

export class RegisterUserDto {
  @ApiProperty({ example: "Ananya Roy" })
  @IsString()
  @IsNotEmpty({ message: "Full name is required" })
  @MinLength(2, { message: "Name must be at least 2 characters" })
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: "+919000011111" })
  @IsString()
  @IsNotEmpty({ message: "Mobile number is required" })
  phone: string;

  @ApiProperty({ example: "ananya@example.com", required: false })
  @IsOptional()
  @IsEmail({}, { message: "Please provide a valid email address" })
  email?: string;

  @ApiProperty({ example: "StrongPass123" })
  @IsString()
  @MinLength(6, { message: "Password must be at least 6 characters" })
  @MaxLength(100)
  password: string;

  @ApiProperty({ enum: [UserRole.RIDER, UserRole.DRIVER], default: UserRole.RIDER })
  @IsEnum(UserRole)
  role: UserRole;
}

export class LoginDto {
  @ApiProperty({ example: "+919000011111" })
  @IsString()
  @IsNotEmpty({ message: "Phone number or email is required" })
  identifier: string;

  @ApiProperty({ example: "StrongPass123" })
  @IsString()
  @IsNotEmpty({ message: "Password is required" })
  password: string;

  @ApiProperty({ enum: UserRole, required: false })
  @IsEnum(UserRole)
  @IsOptional()
  role?: UserRole;
}

export class UpdateProfileDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "Name must be at least 2 characters" })
  @MaxLength(80)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsEmail({}, { message: "Please provide a valid email address" })
  email?: string;

  @ApiProperty({ enum: VehicleCategory, required: false })
  @IsOptional()
  @IsEnum(VehicleCategory)
  preferredVehicle?: VehicleCategory;
}

export class SendOtpDto {
  @ApiProperty({ example: "+919000011111" })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ enum: UserRole, default: UserRole.RIDER })
  @IsEnum(UserRole)
  @IsOptional()
  role?: UserRole;
}

export class VerifyOtpDto {
  @ApiProperty({ example: "+919000011111" })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: "123456" })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ enum: UserRole, default: UserRole.RIDER })
  @IsEnum(UserRole)
  @IsOptional()
  role?: UserRole;
}
