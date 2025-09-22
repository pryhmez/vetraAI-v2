import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MasterSkillsDictionary } from '../../candidate/entities/master-skills-dictionary.entity';

@Injectable()
export class SkillExpansionService {
  private skillMappings: Map<string, string[]> = new Map();
  private cacheInitialized = false;

  constructor(
    @InjectRepository(MasterSkillsDictionary)
    private masterSkillsRepository: Repository<MasterSkillsDictionary>,
  ) {
    this.initializeSkillMappings();
  }

  async expandSkills(jobTitle: string, extractedSkills: string[] = []): Promise<string[]> {
    await this.ensureCacheInitialized();

    const expandedSkills = new Set<string>();

    // Add extracted skills
    extractedSkills.forEach(skill => expandedSkills.add(skill.toLowerCase()));

    // Expand based on job title
    const jobTitleSkills = await this.expandFromJobTitle(jobTitle);
    jobTitleSkills.forEach(skill => expandedSkills.add(skill));

    // Expand based on related skills from master dictionary
    const relatedSkills = await this.expandFromRelatedSkills(Array.from(expandedSkills));
    relatedSkills.forEach(skill => expandedSkills.add(skill));

    return Array.from(expandedSkills);
  }

  private async expandFromJobTitle(jobTitle: string): Promise<string[]> {
    if (!jobTitle) return [];

    const normalizedTitle = jobTitle.toLowerCase().trim();

    // Check predefined mappings first
    if (this.skillMappings.has(normalizedTitle)) {
      return this.skillMappings.get(normalizedTitle)!;
    }

    // Check for partial matches
    for (const [title, skills] of this.skillMappings.entries()) {
      if (normalizedTitle.includes(title) || title.includes(normalizedTitle)) {
        return skills;
      }
    }

    // Check master skills dictionary
    const masterSkills = await this.masterSkillsRepository
      .createQueryBuilder('skill')
      .where('LOWER(skill.displayName) LIKE :title', { title: `%${normalizedTitle}%` })
      .orWhere(':title = ANY(ARRAY(SELECT LOWER(unnest(skill.aliases))))', { title: normalizedTitle })
      .getMany();

    if (masterSkills.length > 0) {
      const skills = masterSkills.flatMap(skill => [
        skill.standardizedName,
        ...(skill.relatedSkills || [])
      ]);

      // Cache for future use
      this.skillMappings.set(normalizedTitle, skills);
      return skills;
    }

    return [];
  }

  private async expandFromRelatedSkills(skills: string[]): Promise<string[]> {
    if (skills.length === 0) return [];

    const relatedSkills = new Set<string>();

    for (const skill of skills) {
      const masterSkill = await this.masterSkillsRepository.findOne({
        where: { standardizedName: skill.toLowerCase() }
      });

      if (masterSkill && masterSkill.relatedSkills) {
        masterSkill.relatedSkills.forEach(related => relatedSkills.add(related));
      }
    }

    return Array.from(relatedSkills);
  }

  private async ensureCacheInitialized(): Promise<void> {
    if (!this.cacheInitialized) {
      await this.initializeSkillMappings();
      this.cacheInitialized = true;
    }
  }

  private initializeSkillMappings(): void {
    // Predefined skill mappings for common job titles
    this.skillMappings.set('digital marketer', [
      'digital marketing', 'seo', 'sem', 'social media marketing', 'content marketing',
      'google ads', 'facebook ads', 'email marketing', 'analytics', 'conversion optimization'
    ]);

    this.skillMappings.set('backend developer', [
      'nodejs', 'python', 'java', 'api development', 'database design',
      'microservices', 'rest api', 'graphql', 'mongodb', 'postgresql'
    ]);

    this.skillMappings.set('frontend developer', [
      'react', 'vue', 'angular', 'javascript', 'typescript', 'html', 'css',
      'responsive design', 'webpack', 'sass', 'redux'
    ]);

    this.skillMappings.set('fullstack developer', [
      'react', 'nodejs', 'javascript', 'typescript', 'mongodb', 'postgresql',
      'api development', 'frontend', 'backend', 'database design'
    ]);

    this.skillMappings.set('data scientist', [
      'python', 'machine learning', 'data analysis', 'pandas', 'numpy',
      'scikit-learn', 'tensorflow', 'sql', 'statistics', 'data visualization'
    ]);

    this.skillMappings.set('ui/ux designer', [
      'figma', 'sketch', 'adobe xd', 'photoshop', 'illustrator',
      'user research', 'wireframing', 'prototyping', 'design systems'
    ]);

    this.skillMappings.set('devops engineer', [
      'docker', 'kubernetes', 'aws', 'ci/cd', 'jenkins', 'terraform',
      'ansible', 'monitoring', 'linux', 'bash scripting'
    ]);

    this.skillMappings.set('product manager', [
      'product strategy', 'roadmap planning', 'user research', 'analytics',
      'agile', 'scrum', 'stakeholder management', 'market research'
    ]);

    this.skillMappings.set('content creator', [
      'content writing', 'copywriting', 'social media', 'seo writing',
      'blog writing', 'content strategy', 'wordpress', 'cms'
    ]);

    this.skillMappings.set('social media manager', [
      'social media marketing', 'content creation', 'facebook ads',
      'instagram marketing', 'twitter marketing', 'linkedin marketing',
      'social media analytics', 'community management'
    ]);

    // Add variations and synonyms
    this.skillMappings.set('digital marketing', this.skillMappings.get('digital marketer')!);
    this.skillMappings.set('marketing', this.skillMappings.get('digital marketer')!);
    this.skillMappings.set('backend', this.skillMappings.get('backend developer')!);
    this.skillMappings.set('frontend', this.skillMappings.get('frontend developer')!);
    this.skillMappings.set('fullstack', this.skillMappings.get('fullstack developer')!);
    this.skillMappings.set('full stack', this.skillMappings.get('fullstack developer')!);
    this.skillMappings.set('designer', this.skillMappings.get('ui/ux designer')!);
    this.skillMappings.set('devops', this.skillMappings.get('devops engineer')!);
  }

  // Method to get skill suggestions for a query
  async getSkillSuggestions(query: string): Promise<string[]> {
    const suggestions = new Set<string>();
    const lowerQuery = query.toLowerCase();

    // Check predefined mappings
    for (const [title, skills] of this.skillMappings.entries()) {
      if (lowerQuery.includes(title)) {
        skills.forEach(skill => suggestions.add(skill));
      }
    }

    // Check master skills dictionary
    const masterSkills = await this.masterSkillsRepository
      .createQueryBuilder('skill')
      .where('LOWER(skill.displayName) LIKE :query', { query: `%${lowerQuery}%` })
      .orWhere(':query = ANY(ARRAY(SELECT LOWER(unnest(skill.aliases))))', { query: lowerQuery })
      .limit(20)
      .getMany();

    masterSkills.forEach(skill => {
      suggestions.add(skill.standardizedName);
      if (skill.relatedSkills) {
        skill.relatedSkills.slice(0, 3).forEach(related => suggestions.add(related));
      }
    });

    return Array.from(suggestions).slice(0, 15); // Limit to 15 suggestions
  }

  // Method to standardize a skill name
  async standardizeSkillName(skillName: string): Promise<string> {
    const masterSkill = await this.masterSkillsRepository
      .createQueryBuilder('skill')
      .where('LOWER(skill.standardizedName) = :name', { name: skillName.toLowerCase() })
      .orWhere(':name = ANY(ARRAY(SELECT LOWER(unnest(skill.aliases))))', { name: skillName.toLowerCase() })
      .getOne();

    return masterSkill ? masterSkill.standardizedName : skillName.toLowerCase();
  }
}