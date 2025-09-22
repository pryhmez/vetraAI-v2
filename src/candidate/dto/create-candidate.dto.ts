import { IsString, IsEmail, IsNumber, IsArray, IsOptional, IsNotEmpty, Min, Max, IsEnum, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SeniorityLevel, WorkMode, AvailabilityStatus } from '../entities/candidate.entity';

export class CreateCandidateDto {
  @ApiProperty({ description: 'First name of the candidate' })
  @IsString()
  @IsNotEmpty()
  firstname: string;

  @ApiProperty({ description: 'Last name of the candidate' })
  @IsString()
  @IsNotEmpty()
  lastname: string;

  @ApiProperty({ description: 'Email address of the candidate' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ description: 'Phone number of the candidate' })
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiProperty({ description: 'Years of experience', minimum: 0, maximum: 50 })
  @IsNumber()
  @Min(0)
  @Max(50)
  yearsExperience: number;

  @ApiPropertyOptional({
    description: 'Seniority level',
    enum: SeniorityLevel
  })
  @IsOptional()
  @IsEnum(SeniorityLevel)
  seniorityLevel?: SeniorityLevel;

  @ApiPropertyOptional({
    description: 'Preferred work mode',
    enum: WorkMode
  })
  @IsOptional()
  @IsEnum(WorkMode)
  preferredWorkMode?: WorkMode;

  @ApiProperty({ description: 'Country of residence' })
  @IsString()
  @IsNotEmpty()
  country: string;

  @ApiProperty({ description: 'State of residence' })
  @IsString()
  @IsNotEmpty()
  state: string;

  @ApiPropertyOptional({ description: 'City of residence' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: 'Minimum salary expectation' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryExpectationMin?: number;

  @ApiPropertyOptional({ description: 'Maximum salary expectation' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryExpectationMax?: number;

  @ApiPropertyOptional({ description: 'Salary currency (3-letter code)', example: 'USD' })
  @IsOptional()
  @IsString()
  salaryCurrency?: string;

  @ApiPropertyOptional({
    description: 'Availability status',
    enum: AvailabilityStatus,
    default: AvailabilityStatus.AVAILABLE
  })
  @IsOptional()
  @IsEnum(AvailabilityStatus)
  availabilityStatus?: AvailabilityStatus;

  @ApiPropertyOptional({ description: 'Available from date (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  availableFrom?: string;

  // Legacy fields (will be moved to normalized tables later)
  @ApiPropertyOptional({ description: 'Primary technical skills', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  primarySkills?: string[];

  @ApiPropertyOptional({ description: 'Soft skills', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  softSkills?: string[];

  @ApiPropertyOptional({ description: 'LinkedIn profile URL' })
  @IsOptional()
  @IsString()
  linkedinProfile?: string;

  @ApiPropertyOptional({ description: 'GitHub portfolio URL' })
  @IsOptional()
  @IsString()
  githubPortfolio?: string;

  @ApiPropertyOptional({ description: 'Portfolio website URL' })
  @IsOptional()
  @IsString()
  portfolioWebsite?: string;

  @ApiPropertyOptional({ description: 'S3 key for CV file' })
  @IsOptional()
  @IsString()
  cvS3Key?: string;

  @ApiPropertyOptional({ description: 'S3 key for profile photo' })
  @IsOptional()
  @IsString()
  profilePhotoS3Key?: string;

  @ApiPropertyOptional({ description: 'Submission ID for tracking' })
  @IsOptional()
  @IsString()
  submissionId?: string;

  @ApiPropertyOptional({ description: 'Source of candidate (form, import, referral, etc.)' })
  @IsOptional()
  @IsString()
  source?: string;
}