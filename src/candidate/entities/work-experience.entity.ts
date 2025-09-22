import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Index, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Candidate } from './candidate.entity';

export enum CompanySize {
  STARTUP = 'startup', // 1-10 employees
  SMALL = 'small', // 11-50 employees
  MEDIUM = 'medium', // 51-200 employees
  LARGE = 'large', // 201-1000 employees
  ENTERPRISE = 'enterprise' // 1000+ employees
}

export enum EmploymentType {
  FULL_TIME = 'full_time',
  PART_TIME = 'part_time',
  CONTRACT = 'contract',
  FREELANCE = 'freelance',
  INTERNSHIP = 'internship'
}

@Entity('work_experiences')
@Index(['candidateId', 'startDate']) // Index for candidate + chronological queries
@Index(['positionTitle', 'companyName']) // Index for position + company searches
@Index(['industry', 'companySize']) // Index for industry + size filtering
export class WorkExperience {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'candidate_id', type: 'uuid' })
  candidateId: string;

  @Column({ name: 'company_name', nullable: false })
  @Index() // Index for company searches
  companyName: string;

  @Column({ name: 'position_title', nullable: false })
  @Index() // Index for position searches
  positionTitle: string;

  @Column({ name: 'start_date', type: 'date', nullable: false })
  startDate: Date;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate?: Date;

  @Column({ name: 'is_current', type: 'boolean', default: false })
  @Index() // Index for current job filtering
  isCurrent: boolean;

  @Column({ name: 'duration_months', type: 'integer', nullable: true })
  @Index() // Index for duration filtering
  durationMonths?: number;

  @Column({
    type: 'enum',
    enum: EmploymentType,
    name: 'employment_type',
    default: EmploymentType.FULL_TIME
  })
  employmentType: EmploymentType;

  @Column({ nullable: true })
  @Index() // Index for industry filtering
  industry?: string;

  @Column({
    type: 'enum',
    enum: CompanySize,
    name: 'company_size',
    nullable: true
  })
  companySize?: CompanySize;

  @Column({ name: 'company_location', nullable: true })
  companyLocation?: string;

  @Column({ name: 'job_description', type: 'text', nullable: true })
  jobDescription?: string;

  @Column('text', { name: 'responsibilities', array: true, nullable: true })
  responsibilities?: string[];

  @Column('text', { name: 'achievements', array: true, nullable: true })
  achievements?: string[];

  @Column('text', { name: 'technologies_used', array: true, nullable: true })
  technologiesUsed?: string[];

  @Column({ name: 'team_size', type: 'integer', nullable: true })
  teamSize?: number;

  @Column({ name: 'reporting_to', nullable: true })
  reportingTo?: string;

  @Column({ name: 'salary_amount', type: 'decimal', precision: 10, scale: 2, nullable: true })
  salaryAmount?: number;

  @Column({ name: 'salary_currency', length: 3, nullable: true })
  salaryCurrency?: string;

  @Column({ name: 'reason_for_leaving', nullable: true })
  reasonForLeaving?: string;

  @Column({ name: 'reference_contact', nullable: true })
  referenceContact?: string;

  @Column({ name: 'source', nullable: true })
  source?: string; // cv, linkedin, manual_entry, etc.

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relationships
  @ManyToOne(() => Candidate, candidate => candidate.workExperiences, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'candidate_id' })
  candidate: Candidate;
}