import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ROLES, type Role } from '../roles';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateWorkspaceDto {
  @ApiProperty({ example: 'Platform Team' })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  @Matches(/^[^<>]*$/, { message: 'name contains invalid characters' })
  name: string;
}

export class UpdateWorkspaceDto extends CreateWorkspaceDto {}

export class DeleteWorkspaceDto {
  @ApiProperty({ description: 'Must equal the workspace name, as a confirmation' })
  @IsString()
  @MaxLength(80)
  confirmName: string;
}

export class AddMemberDto {
  @ApiProperty({ example: 'dev@example.com' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES)
  role: Role;
}

export class UpdateMemberDto {
  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES)
  role: Role;
}
