import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegisterDto {
  @ApiProperty({ example: 'ada@example.com' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'Ada Lovelace' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  @Matches(/^[^<>]*$/, { message: 'name contains invalid characters' })
  name: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  password: string;

  @ApiPropertyOptional({ example: 'Acme AI' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  @Matches(/^[^<>]*$/, { message: 'workspaceName contains invalid characters' })
  workspaceName?: string;
}

export class LoginDto {
  @ApiProperty()
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @IsString()
  @Length(1, 128)
  password: string;
}

export class UpdateProfileDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  @Matches(/^[^<>]*$/, { message: 'name contains invalid characters' })
  name: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  currentPassword: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  newPassword: string;
}
