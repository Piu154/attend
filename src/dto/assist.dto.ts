import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { SERVICES } from '../common/services'
export const REQUEST_TYPES = SERVICES.map((s) => s.key);

export class CreateRequestDto {
  @IsIn(REQUEST_TYPES) type: string;
  @IsOptional() @IsString() @MaxLength(300) details?: string;
}
export class StaffActionDto {
  @IsOptional() @IsString() @MaxLength(30) staff?: string; // "Staff 1", picked on the phone that taps the button
}
export class RejectRequestDto {
  @IsOptional() @IsString() @MaxLength(120) reason?: string;
}
export class QueueQueryDto {
  @IsOptional() @IsUUID() branchId?: string;
}
