import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Index, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Candidate } from './candidate.entity';

export enum SkillCategory {
  PROGRAMMING_LANGUAGE = 'programming_language',
  FRONTEND_FRAMEWORK = 'frontend_framework',
  BACKEND_FRAMEWORK = 'backend_framework',
  DATABASE = 'database',
  CLOUD_PLATFORM = 'cloud_platform',
  DEVOPS_TOOL = 'devops_tool',
  DESIGN_TOOL = 'design_tool',
  MARKETING_TOOL = 'marketing_tool',
  DIGITAL_MARKETING = 'digital_marketing',
  PROJECT_MANAGEMENT = 'project_management',
  SOFT_SKILL = 'soft_skill',
  CERTIFICATION = 'certification',
  OTHER = 'other'
}

export enum ProficiencyLevel {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
  EXPERT = 'expert'
}

@Entity('candidate_skills')
@Index(['candidateId', 'skillName']) // Composite index for candidate + skill queries
@Index(['skillName', 'proficiencyLevel']) // Index for skill + proficiency queries
@Index(['skillCategory', 'proficiencyLevel']) // Index for category + proficiency queries
export class CandidateSkill {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'candidate_id', type: 'uuid' })
  candidateId: string;

  @Column({ name: 'skill_name', nullable: false })
  @Index() // Index for skill name searches
  skillName: string;

  @Column({ name: 'standardized_name', nullable: false })
  @Index() // Index for standardized skill searches
  standardizedName: string;

  @Column({
    type: 'enum',
    enum: SkillCategory,
    name: 'skill_category',
    nullable: false
  })
  @Index() // Index for category filtering
  skillCategory: SkillCategory;

  @Column({
    type: 'enum',
    enum: ProficiencyLevel,
    name: 'proficiency_level',
    default: ProficiencyLevel.INTERMEDIATE
  })
  @Index() // Index for proficiency filtering
  proficiencyLevel: ProficiencyLevel;

  @Column({ name: 'years_experience', type: 'decimal', precision: 3, scale: 1, nullable: true })
  yearsExperience?: number;

  @Column({ name: 'is_primary_skill', type: 'boolean', default: false })
  @Index() // Index for primary skill filtering
  isPrimarySkill: boolean;

  @Column({ name: 'is_certified', type: 'boolean', default: false })
  isCertified: boolean;

  @Column({ name: 'certification_name', nullable: true })
  certificationName?: string;

  @Column({ name: 'last_used', type: 'date', nullable: true })
  lastUsed?: Date;

  @Column({ name: 'source', nullable: true })
  source?: string; // cv, manual_entry, linkedin, etc.

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relationships
  @ManyToOne(() => Candidate, candidate => candidate.candidateSkills, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'candidate_id' })
  candidate: Candidate;
}