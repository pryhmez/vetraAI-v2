import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Index, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Candidate } from './candidate.entity';

export enum ProjectType {
  PERSONAL = 'personal',
  PROFESSIONAL = 'professional',
  OPEN_SOURCE = 'open_source',
  ACADEMIC = 'academic',
  FREELANCE = 'freelance',
  HACKATHON = 'hackathon'
}

export enum ProjectStatus {
  COMPLETED = 'completed',
  IN_PROGRESS = 'in_progress',
  PAUSED = 'paused',
  CANCELLED = 'cancelled'
}

@Entity('projects')
@Index(['candidateId', 'startDate']) // Index for candidate + chronological queries
@Index(['projectType', 'status']) // Index for type + status filtering
export class Project {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'candidate_id', type: 'uuid' })
  candidateId: string;

  @Column({ name: 'project_name', nullable: false })
  @Index() // Index for project name searches
  projectName: string;

  @Column({ name: 'project_description', type: 'text', nullable: true })
  projectDescription?: string;

  @Column({
    type: 'enum',
    enum: ProjectType,
    name: 'project_type',
    default: ProjectType.PERSONAL
  })
  @Index() // Index for project type filtering
  projectType: ProjectType;

  @Column({
    type: 'enum',
    enum: ProjectStatus,
    name: 'status',
    default: ProjectStatus.COMPLETED
  })
  @Index() // Index for status filtering
  status: ProjectStatus;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate?: Date;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate?: Date;

  @Column({ name: 'duration_months', type: 'integer', nullable: true })
  durationMonths?: number;

  @Column('text', { name: 'technologies_used', array: true, nullable: true })
  technologiesUsed?: string[];

  @Column('text', { name: 'key_features', array: true, nullable: true })
  keyFeatures?: string[];

  @Column('text', { name: 'challenges_solved', array: true, nullable: true })
  challengesSolved?: string[];

  @Column({ name: 'team_size', type: 'integer', nullable: true })
  teamSize?: number;

  @Column({ name: 'role_in_project', nullable: true })
  roleInProject?: string;

  @Column({ name: 'github_url', nullable: true })
  githubUrl?: string;

  @Column({ name: 'live_demo_url', nullable: true })
  liveDemoUrl?: string;

  @Column({ name: 'documentation_url', nullable: true })
  documentationUrl?: string;

  @Column('text', { name: 'screenshots_urls', array: true, nullable: true })
  screenshotsUrls?: string[];

  @Column({ name: 'client_company', nullable: true })
  clientCompany?: string;

  @Column({ name: 'project_budget', type: 'decimal', precision: 10, scale: 2, nullable: true })
  projectBudget?: number;

  @Column({ name: 'budget_currency', length: 3, nullable: true })
  budgetCurrency?: string;

  @Column('text', { name: 'awards_recognition', array: true, nullable: true })
  awardsRecognition?: string[];

  @Column({ name: 'is_featured', type: 'boolean', default: false })
  @Index() // Index for featured projects
  isFeatured: boolean;

  @Column({ name: 'source', nullable: true })
  source?: string; // cv, github, manual_entry, etc.

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relationships
  @ManyToOne(() => Candidate, candidate => candidate.projects, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'candidate_id' })
  candidate: Candidate;
}