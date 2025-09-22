import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, JoinColumn, Index } from 'typeorm';
import { Candidate } from '../../candidate/entities/candidate.entity';

export enum ProcessingStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

@Entity('cv_analyses')
@Index(['candidateId']) // Index for candidate lookups
@Index(['processingStatus']) // Index for status filtering
export class CVAnalysis {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'candidate_id', type: 'uuid', nullable: false })
  candidateId: string;

  @Column({ name: 'cv_url', nullable: false })
  cvUrl: string;

  @Column({ name: 'cv_file_name', nullable: true })
  cvFileName?: string;

  @Column({ name: 'cv_file_size', type: 'integer', nullable: true })
  cvFileSize?: number;

  @Column({
    type: 'enum',
    enum: ProcessingStatus,
    name: 'processing_status',
    default: ProcessingStatus.PENDING
  })
  processingStatus: ProcessingStatus;

  @Column({ name: 'processing_error', type: 'text', nullable: true })
  processingError?: string;

  @Column({ name: 'extracted_text', type: 'text', nullable: true })
  extractedText?: string;

  @Column({ name: 'text_extraction_confidence', type: 'decimal', precision: 3, scale: 2, nullable: true })
  textExtractionConfidence?: number;

  // Raw AI extraction results (for debugging and reprocessing)
  @Column({ name: 'raw_ai_extraction', type: 'jsonb', nullable: true })
  rawAiExtraction?: any;

  // Standardized skills for fast querying
  @Column({ name: 'standardized_skills', type: 'jsonb', nullable: true })
  standardizedSkills?: {
    technical_skills: Array<{
      skill: string;
      standardized_name: string;
      category: string;
      proficiency: string;
      years_experience?: number;
    }>;
    soft_skills: Array<{
      skill: string;
      standardized_name: string;
    }>;
    tools: Array<{
      skill: string;
      standardized_name: string;
      category: string;
    }>;
  };

  // Flattened searchable skills array for fast database queries
  @Column('text', { name: 'searchable_skills', array: true, nullable: true })
  @Index('gin', ['searchableSkills']) // GIN index for array searches
  searchableSkills?: string[];

  // Legacy fields (keeping for backward compatibility)
  @Column('text', { array: true, nullable: true })
  skills?: string[];

  @Column('text', { name: 'soft_skills', array: true, nullable: true })
  softSkills?: string[];

  @Column({ name: 'experience_summary', type: 'text', nullable: true })
  experienceSummary?: string;

  // AI-generated summary for candidate evaluation
  @Column({ name: 'ai_generated_summary', type: 'text', nullable: true })
  aiGeneratedSummary?: string;

  @Column('text', { name: 'key_strengths', array: true, nullable: true })
  keyStrengths?: string[];

  @Column('text', { name: 'career_highlights', array: true, nullable: true })
  careerHighlights?: string[];

  @Column({ type: 'jsonb', nullable: true })
  education?: any;

  @Column('text', { array: true, nullable: true })
  certifications?: string[];

  @Column({ name: 'years_experience', nullable: true })
  yearsExperience?: number;

  @Column({ name: 'work_experience', type: 'jsonb', nullable: true })
  workExperience?: any;

  @Column({ type: 'jsonb', nullable: true })
  projects?: any;

  @Column('text', { array: true, nullable: true })
  achievements?: string[];

  @Column('text', { name: 'leadership_experience', array: true, nullable: true })
  leadershipExperience?: string[];

  // AI analysis metadata
  @Column({ name: 'ai_model_used', nullable: true })
  aiModelUsed?: string;

  @Column({ name: 'ai_processing_time', type: 'integer', nullable: true })
  aiProcessingTime?: number; // in milliseconds

  @Column({ name: 'confidence_score', type: 'decimal', precision: 3, scale: 2, nullable: true })
  confidenceScore?: number;

  @Column({ name: 'needs_manual_review', type: 'boolean', default: false })
  @Index() // Index for manual review filtering
  needsManualReview: boolean;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy?: string;

  @Column({ name: 'reviewed_at', type: 'timestamp', nullable: true })
  reviewedAt?: Date;

  @Column({ name: 'raw_json', type: 'jsonb', nullable: true })
  rawJson?: any;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToOne(() => Candidate, candidate => candidate.cvAnalysis)
  @JoinColumn({ name: 'candidate_id' })
  candidate: Candidate;
}