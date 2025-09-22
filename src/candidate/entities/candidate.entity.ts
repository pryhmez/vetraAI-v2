import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, OneToMany, Index } from 'typeorm';
import { CVAnalysis } from '../../cv-analysis/entities/cv-analysis.entity';
import { CandidateSkill } from './candidate-skill.entity';
import { WorkExperience } from './work-experience.entity';
import { Project } from './project.entity';

export enum SeniorityLevel {
  JUNIOR = 'junior',
  MID = 'mid',
  SENIOR = 'senior',
  LEAD = 'lead',
  PRINCIPAL = 'principal'
}

export enum WorkMode {
  FULLTIME_REMOTE = 'FULLTIME_REMOTE',
  PARTTIME_REMOTE = 'PARTTIME_REMOTE',
  FULLTIME_PHYSICAL = 'FULLTIME_PHYSICAL',
  PARTTIME_PHYSICAL = 'PARTTIME_PHYSICAL',
  FULLTIME_HYBRID = 'FULLTIME_HYBRID',
  PARTTIME_HYBRID = 'PARTTIME_HYBRID'
}

export enum AvailabilityStatus {
  AVAILABLE = 'available',
  EMPLOYED_OPEN = 'employed_open',
  EMPLOYED_NOT_LOOKING = 'employed_not_looking',
  UNAVAILABLE = 'unavailable'
}

@Entity('candidates')
@Index(['country', 'state', 'yearsExperience']) // Composite index for location + experience queries
@Index(['seniorityLevel', 'availabilityStatus']) // Index for seniority + availability queries
export class Candidate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'firstname', nullable: false })
  @Index() // Index for name searches
  firstname: string;

  @Column({ name: 'lastname', nullable: false })
  @Index() // Index for name searches
  lastname: string;

  @Column({ unique: true, nullable: false })
  email: string;

  @Column({ name: 'phone_number', nullable: false })
  phoneNumber: string;

  @Column({ name: 'years_experience', nullable: false })
  @Index() // Index for experience filtering
  yearsExperience: number;

  @Column({
    type: 'enum',
    enum: SeniorityLevel,
    name: 'seniority_level',
    nullable: true,
    default: null
  })
  @Index() // Index for seniority filtering
  seniorityLevel?: SeniorityLevel;

  @Column({
    type: 'enum',
    enum: WorkMode,
    name: 'preferred_work_mode',
    nullable: true // Temporarily nullable to handle migration
  })
  @Index() // Index for work mode filtering
  preferredWorkMode: WorkMode;

  // Location fields with indexes for geographic queries
  @Column({ nullable: false })
  @Index() // Index for country filtering
  country: string;

  @Column({ nullable: false })
  @Index() // Index for state filtering
  state: string;

  @Column({ nullable: true })
  @Index() // Index for city filtering
  city?: string;

  // Salary expectations
  @Column({ name: 'salary_expectation_min', type: 'decimal', precision: 10, scale: 2, nullable: true })
  salaryExpectationMin?: number;

  @Column({ name: 'salary_expectation_max', type: 'decimal', precision: 10, scale: 2, nullable: true })
  salaryExpectationMax?: number;

  @Column({ name: 'salary_currency', length: 3, default: 'USD', nullable: true })
  salaryCurrency?: string;

  // Availability and status
  @Column({
    type: 'enum',
    enum: AvailabilityStatus,
    name: 'availability_status',
    default: AvailabilityStatus.AVAILABLE
  })
  @Index() // Index for availability filtering
  availabilityStatus: AvailabilityStatus;

  @Column({ name: 'available_from', type: 'date', nullable: true })
  availableFrom?: Date;

  // Legacy fields (keeping for backward compatibility, will be moved to normalized tables)
  @Column('text', { name: 'primary_skills', array: true, nullable: true, default: [] })
  primarySkills: string[];

  @Column('text', { name: 'soft_skills', array: true, nullable: true, default: [] })
  softSkills: string[];

  // Professional profiles
  @Column({ name: 'linkedin_profile', nullable: true })
  linkedinProfile?: string;

  @Column({ name: 'github_portfolio', nullable: true })
  githubPortfolio?: string;

  @Column({ name: 'portfolio_website', nullable: true })
  portfolioWebsite?: string;

  // File storage
  @Column({ name: 'cv_s3_key', nullable: true })
  cvS3Key?: string;

  @Column({ name: 'profile_photo_s3_key', nullable: true })
  profilePhotoS3Key?: string;

  // Tracking and metadata
  @Column({ name: 'submission_id', nullable: true })
  submissionId?: string;

  @Column({ name: 'source', nullable: true })
  source?: string; // How they were added (form, import, referral, etc.)

  @Column({ name: 'last_active', type: 'timestamp', nullable: true })
  lastActive?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relationships
  @OneToOne(() => CVAnalysis, cvAnalysis => cvAnalysis.candidate)
  cvAnalysis?: CVAnalysis;

  @OneToMany(() => CandidateSkill, candidateSkill => candidateSkill.candidate)
  candidateSkills?: CandidateSkill[];

  @OneToMany(() => WorkExperience, workExperience => workExperience.candidate)
  workExperiences?: WorkExperience[];

  @OneToMany(() => Project, project => project.candidate)
  projects?: Project[];
}