
import {
  IsEmail,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterVenueDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  venueName: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(10)
  @MaxLength(20)
  contactNumber: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  address: string;

  @IsIn(['RESTAURANT', 'MALL_FOOD_COURT'])
  tenantType: 'RESTAURANT' | 'MALL_FOOD_COURT';
}
