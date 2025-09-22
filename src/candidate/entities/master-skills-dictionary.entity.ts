import { Entity, Column, PrimaryGeneratedColumn, Index, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { SkillCategory } from './candidate-skill.entity';

@Entity('master_skills_dictionary')
@Index(['standardizedName']) // Index for standardized name lookups
@Index(['category']) // Index for category filtering
export class MasterSkillsDictionary {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'standardized_name', unique: true, nullable: false })
  standardizedName: string;

  @Column({ name: 'display_name', nullable: false })
  displayName: string;

  @Column({
    type: 'enum',
    enum: SkillCategory,
    nullable: false
  })
  category: SkillCategory;

  @Column('text', { array: true, nullable: true })
  aliases?: string[]; // Alternative names/spellings for this skill

  @Column('text', { name: 'related_skills', array: true, nullable: true })
  relatedSkills?: string[]; // Skills that are commonly used together

  @Column({ name: 'parent_skill', nullable: true })
  parentSkill?: string; // For hierarchical skills (e.g., React -> JavaScript)

  @Column('text', { name: 'child_skills', array: true, nullable: true })
  childSkills?: string[]; // Sub-skills or specializations

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'popularity_score', type: 'integer', default: 0 })
  @Index() // Index for popularity-based sorting
  popularityScore: number; // How often this skill appears in job searches

  @Column({ name: 'demand_score', type: 'integer', default: 0 })
  demandScore: number; // Market demand for this skill

  @Column({ name: 'is_trending', type: 'boolean', default: false })
  @Index() // Index for trending skills
  isTrending: boolean;

  @Column({ name: 'official_website', nullable: true })
  officialWebsite?: string;

  @Column({ name: 'learning_resources', type: 'jsonb', nullable: true })
  learningResources?: {
    documentation?: string;
    tutorials?: string[];
    certifications?: string[];
  };

  @Column({ name: 'typical_salary_range', type: 'jsonb', nullable: true })
  typicalSalaryRange?: {
    junior: { min: number; max: number };
    mid: { min: number; max: number };
    senior: { min: number; max: number };
    currency: string;
  };

  @Column({ name: 'is_active', type: 'boolean', default: true })
  @Index() // Index for active skills filtering
  isActive: boolean;

  @Column({ name: 'created_by', nullable: true })
  createdBy?: string; // User or system that added this skill

  @Column({ name: 'last_updated_by', nullable: true })
  lastUpdatedBy?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}