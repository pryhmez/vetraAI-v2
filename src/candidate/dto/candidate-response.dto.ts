import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SeniorityLevel, WorkMode, AvailabilityStatus } from '../entities/candidate.entity';

export class CandidateResponseDto {
  @ApiProperty({ description: 'Unique identifier' })
  id: string;

  @ApiProperty({ description: 'First name' })
  firstname: string;

  @ApiProperty({ description: 'Last name' })
  lastname: string;

  @ApiProperty({ description: 'Email address' })
  email: string;

  @ApiProperty({ description: 'Phone number' })
  phoneNumber: string;

  @ApiProperty({ description: 'Years of experience' })
  yearsExperience: number;

  @ApiPropertyOptional({ description: 'Seniority level', enum: SeniorityLevel })
  seniorityLevel?: SeniorityLevel;

  @ApiPropertyOptional({ description: 'Preferred work mode', enum: WorkMode })
  preferredWorkMode?: WorkMode;

  @ApiProperty({ description: 'Country' })
  country: string;

  @ApiProperty({ description: 'State' })
  state: string;

  @ApiPropertyOptional({ description: 'City' })
  city?: string;

  @ApiPropertyOptional({ description: 'Minimum salary expectation' })
  salaryExpectationMin?: number;

  @ApiPropertyOptional({ description: 'Maximum salary expectation' })
  salaryExpectationMax?: number;

  @ApiPropertyOptional({ description: 'Salary currency' })
  salaryCurrency?: string;

  @ApiProperty({ description: 'Availability status', enum: AvailabilityStatus })
  availabilityStatus: AvailabilityStatus;

  @ApiPropertyOptional({ description: 'Available from date' })
  availableFrom?: Date;

  @ApiProperty({ description: 'Primary skills', type: [String] })
  primarySkills: string[];

  @ApiProperty({ description: 'Soft skills', type: [String] })
  softSkills: string[];

  @ApiPropertyOptional({ description: 'LinkedIn profile' })
  linkedinProfile?: string;

  @ApiPropertyOptional({ description: 'GitHub portfolio' })
  githubPortfolio?: string;

  @ApiPropertyOptional({ description: 'Portfolio website' })
  portfolioWebsite?: string;

  @ApiPropertyOptional({ description: 'CV S3 key' })
  cvS3Key?: string;

  @ApiPropertyOptional({ description: 'Profile photo S3 key' })
  profilePhotoS3Key?: string;

  @ApiPropertyOptional({ description: 'Submission ID' })
  submissionId?: string;

  @ApiPropertyOptional({ description: 'Source of candidate' })
  source?: string;

  @ApiPropertyOptional({ description: 'Last active date' })
  lastActive?: Date;

  @ApiProperty({ description: 'Creation date' })
  createdAt: Date;

  @ApiProperty({ description: 'Last update date' })
  updatedAt: Date;

  // Submission status for main service
  @ApiProperty({ description: 'Submission status', default: 'received' })
  submissionStatus: 'received' | 'processing' | 'completed' | 'failed';

  @ApiPropertyOptional({ description: 'CV processing status' })
  cvProcessingStatus?: 'queued' | 'processing' | 'completed' | 'failed';

  @ApiPropertyOptional({ description: 'Processing message' })
  processingMessage?: string;

  // Related data (optional, loaded with relations)
  @ApiPropertyOptional({ description: 'CV analysis data' })
  cvAnalysis?: any;

  @ApiPropertyOptional({ description: 'Candidate skills', type: [Object] })
  candidateSkills?: any[];

  @ApiPropertyOptional({ description: 'Work experiences', type: [Object] })
  workExperiences?: any[];

  @ApiPropertyOptional({ description: 'Projects', type: [Object] })
  projects?: any[];
}