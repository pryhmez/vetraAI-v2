import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { MasterSkillsDictionary } from '../../candidate/entities/master-skills-dictionary.entity';
import { SkillCategory } from '../../candidate/entities/candidate-skill.entity';

export interface StandardizedSkill {
  originalName: string;
  standardizedName: string;
  category: SkillCategory;
  aliases: string[];
  relatedSkills: string[];
  confidence: number;
}

export interface SkillStandardizationResult {
  technicalSkills: StandardizedSkill[];
  softSkills: StandardizedSkill[];
  tools: StandardizedSkill[];
  frameworks: StandardizedSkill[];
  searchableSkills: string[]; // Flattened array for database queries
}

@Injectable()
export class SkillStandardizationService {
  private genAI: GoogleGenerativeAI;
  private model: any;
  private skillsCache = new Map<string, StandardizedSkill>();

  constructor(
    @InjectRepository(MasterSkillsDictionary)
    private masterSkillsRepository: Repository<MasterSkillsDictionary>,
    private configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    }
  }

  async standardizeSkills(skills: {
    technical: string[];
    soft: string[];
    tools: string[];
    frameworks: string[];
  }): Promise<SkillStandardizationResult> {
    console.log(`🔧 Standardizing ${skills.technical.length + skills.soft.length + skills.tools.length + skills.frameworks.length} total skills using basic standardization (AI disabled to save quota)`);

    // Process each category
    const [technicalSkills, softSkills, tools, frameworks] = await Promise.all([
      this.standardizeSkillCategory(skills.technical, 'technical'),
      this.standardizeSkillCategory(skills.soft, 'soft'),
      this.standardizeSkillCategory(skills.tools, 'tools'),
      this.standardizeSkillCategory(skills.frameworks, 'frameworks'),
    ]);

    // Create searchable skills array
    const searchableSkills = this.createSearchableSkillsArray({
      technicalSkills,
      softSkills,
      tools,
      frameworks,
    });

    return {
      technicalSkills,
      softSkills,
      tools,
      frameworks,
      searchableSkills,
    };
  }

  private async standardizeSkillCategory(
    skills: string[],
    category: 'technical' | 'soft' | 'tools' | 'frameworks'
  ): Promise<StandardizedSkill[]> {
    if (!skills || skills.length === 0) return [];

    const standardizedSkills: StandardizedSkill[] = [];

    for (const skill of skills) {
      const cleanSkill = this.cleanSkillName(skill);
      if (!cleanSkill) continue;

      // Check cache first
      const cacheKey = `${category}:${cleanSkill.toLowerCase()}`;
      if (this.skillsCache.has(cacheKey)) {
        standardizedSkills.push(this.skillsCache.get(cacheKey)!);
        continue;
      }

      // Check master dictionary
      const masterSkill = await this.findInMasterDictionary(cleanSkill);
      if (masterSkill) {
        const standardized = this.mapFromMasterSkill(cleanSkill, masterSkill);
        this.skillsCache.set(cacheKey, standardized);
        standardizedSkills.push(standardized);
        continue;
      }

      // Use AI standardization as fallback
      const aiStandardized = await this.standardizeWithAI(cleanSkill, category);
      if (aiStandardized) {
        this.skillsCache.set(cacheKey, aiStandardized);
        standardizedSkills.push(aiStandardized);

        // Optionally add to master dictionary for future use
        await this.addToMasterDictionary(aiStandardized);
      }
    }

    return standardizedSkills;
  }

  private async findInMasterDictionary(skillName: string): Promise<MasterSkillsDictionary | null> {
    const lowerSkillName = skillName.toLowerCase();

    // Try exact match first
    let masterSkill = await this.masterSkillsRepository.findOne({
      where: { standardizedName: lowerSkillName }
    });

    if (masterSkill) return masterSkill;

    // Try alias match
    masterSkill = await this.masterSkillsRepository
      .createQueryBuilder('skill')
      .where(':skillName = ANY(skill.aliases)', { skillName: lowerSkillName })
      .getOne();

    return masterSkill;
  }

  private mapFromMasterSkill(originalName: string, masterSkill: MasterSkillsDictionary): StandardizedSkill {
    return {
      originalName,
      standardizedName: masterSkill.standardizedName,
      category: this.mapToSkillCategory(masterSkill.category),
      aliases: masterSkill.aliases || [],
      relatedSkills: masterSkill.relatedSkills || [],
      confidence: 0.95, // High confidence for master dictionary matches
    };
  }

  private async standardizeWithAI(skillName: string, category: string): Promise<StandardizedSkill | null> {
    // TEMPORARILY DISABLED: AI standardization uses too many API calls
    // Use basic standardization instead to save quota for main CV analysis
    console.log(`⚠️ Skipping AI standardization for ${skillName} to save API quota`);
    return this.basicStandardization(skillName, category);

    /* ORIGINAL AI CODE - COMMENTED OUT TO SAVE QUOTA
    if (!this.model) {
      return this.basicStandardization(skillName, category);
    }

    try {
      const prompt = this.buildStandardizationPrompt(skillName, category);
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const standardizationText = response.text();

      return this.parseAIStandardizationResponse(skillName, standardizationText);
    } catch (error) {
      console.error(`AI standardization failed for ${skillName}:`, error);
      return this.basicStandardization(skillName, category);
    }
    */
  }

  private buildStandardizationPrompt(skillName: string, category: string): string {
    return `
Standardize this ${category} skill: "${skillName}"

Return ONLY a JSON object with this structure:
{
  "standardizedName": "standard_industry_name",
  "category": "programming_language|frontend_framework|backend_framework|database|cloud_platform|devops_tool|design_tool|marketing_tool|digital_marketing|project_management|soft_skill|certification|other",
  "aliases": ["alternative_names", "common_variations"],
  "relatedSkills": ["commonly_used_with", "similar_skills"],
  "confidence": 0.85
}

Rules:
1. Use lowercase for standardizedName (e.g., "javascript", "react", "python")
2. Fix common typos and variations (e.g., "reactjs" → "react", "node js" → "nodejs")
3. Choose the most appropriate category
4. Include common aliases and variations
5. List skills commonly used together
6. Set confidence 0.0-1.0 based on how certain you are
7. Return valid JSON only, no markdown
`;
  }

  private parseAIStandardizationResponse(originalName: string, responseText: string): StandardizedSkill | null {
    try {
      let cleanedText = responseText.trim();
      cleanedText = cleanedText.replace(/```json\s*/, '').replace(/```\s*$/, '');

      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleanedText = jsonMatch[0];
      }

      const parsed = JSON.parse(cleanedText);

      return {
        originalName,
        standardizedName: parsed.standardizedName || originalName.toLowerCase(),
        category: this.mapToSkillCategory(parsed.category) || SkillCategory.OTHER,
        aliases: Array.isArray(parsed.aliases) ? parsed.aliases : [],
        relatedSkills: Array.isArray(parsed.relatedSkills) ? parsed.relatedSkills : [],
        confidence: Math.max(0.1, Math.min(1.0, parsed.confidence || 0.7)),
      };
    } catch (error) {
      console.error(`Failed to parse AI standardization response for ${originalName}:`, error);
      return this.basicStandardization(originalName, 'other');
    }
  }

  private basicStandardization(skillName: string, category: string): StandardizedSkill {
    const standardizedName = this.cleanSkillName(skillName).toLowerCase();

    // Basic mappings for common skills
    const basicMappings: { [key: string]: Partial<StandardizedSkill> } = {
      'js': { standardizedName: 'javascript', category: SkillCategory.PROGRAMMING_LANGUAGE },
      'reactjs': { standardizedName: 'react', category: SkillCategory.FRONTEND_FRAMEWORK },
      'react.js': { standardizedName: 'react', category: SkillCategory.FRONTEND_FRAMEWORK },
      'nodejs': { standardizedName: 'nodejs', category: SkillCategory.BACKEND_FRAMEWORK },
      'node.js': { standardizedName: 'nodejs', category: SkillCategory.BACKEND_FRAMEWORK },
      'python3': { standardizedName: 'python', category: SkillCategory.PROGRAMMING_LANGUAGE },
      'postgresql': { standardizedName: 'postgresql', category: SkillCategory.DATABASE },
      'postgres': { standardizedName: 'postgresql', category: SkillCategory.DATABASE },
    };

    const mapping = basicMappings[standardizedName];

    return {
      originalName: skillName,
      standardizedName: mapping?.standardizedName || standardizedName,
      category: mapping?.category || this.inferCategoryFromName(standardizedName),
      aliases: [],
      relatedSkills: [],
      confidence: 0.6, // Lower confidence for basic standardization
    };
  }

  private inferCategoryFromName(skillName: string): SkillCategory {
    const name = skillName.toLowerCase();

    if (['javascript', 'python', 'java', 'typescript', 'go', 'rust', 'c++', 'c#'].includes(name)) {
      return SkillCategory.PROGRAMMING_LANGUAGE;
    }
    if (['react', 'vue', 'angular', 'svelte'].includes(name)) {
      return SkillCategory.FRONTEND_FRAMEWORK;
    }
    if (['nodejs', 'express', 'django', 'flask', 'spring'].includes(name)) {
      return SkillCategory.BACKEND_FRAMEWORK;
    }
    if (['mysql', 'postgresql', 'mongodb', 'redis'].includes(name)) {
      return SkillCategory.DATABASE;
    }
    if (['aws', 'azure', 'gcp', 'docker', 'kubernetes'].includes(name)) {
      return SkillCategory.CLOUD_PLATFORM;
    }
    if (['leadership', 'communication', 'teamwork', 'problem solving'].includes(name)) {
      return SkillCategory.SOFT_SKILL;
    }

    return SkillCategory.OTHER;
  }

  private mapToSkillCategory(categoryString: string): SkillCategory {
    const mapping: { [key: string]: SkillCategory } = {
      'programming_language': SkillCategory.PROGRAMMING_LANGUAGE,
      'frontend_framework': SkillCategory.FRONTEND_FRAMEWORK,
      'backend_framework': SkillCategory.BACKEND_FRAMEWORK,
      'database': SkillCategory.DATABASE,
      'cloud_platform': SkillCategory.CLOUD_PLATFORM,
      'devops_tool': SkillCategory.DEVOPS_TOOL,
      'design_tool': SkillCategory.DESIGN_TOOL,
      'marketing_tool': SkillCategory.MARKETING_TOOL,
      'digital_marketing': SkillCategory.DIGITAL_MARKETING,
      'project_management': SkillCategory.PROJECT_MANAGEMENT,
      'soft_skill': SkillCategory.SOFT_SKILL,
      'certification': SkillCategory.CERTIFICATION,
    };

    return mapping[categoryString] || SkillCategory.OTHER;
  }

  private cleanSkillName(skillName: string): string {
    return skillName
      .trim()
      .replace(/[^\w\s\-+#.]/g, '') // Keep alphanumeric, spaces, hyphens, plus, hash, dot
      .replace(/\s+/g, ' ')
      .trim();
  }

  private createSearchableSkillsArray(skills: {
    technicalSkills: StandardizedSkill[];
    softSkills: StandardizedSkill[];
    tools: StandardizedSkill[];
    frameworks: StandardizedSkill[];
  }): string[] {
    const searchableSkills = new Set<string>();

    // Add all standardized names
    [...skills.technicalSkills, ...skills.softSkills, ...skills.tools, ...skills.frameworks]
      .forEach(skill => {
        searchableSkills.add(skill.standardizedName);

        // Add related skills for broader matching
        skill.relatedSkills.forEach(related => searchableSkills.add(related));

        // Add high-confidence aliases
        if (skill.confidence > 0.8) {
          skill.aliases.forEach(alias => searchableSkills.add(alias));
        }
      });

    return Array.from(searchableSkills);
  }

  private async addToMasterDictionary(skill: StandardizedSkill): Promise<void> {
    try {
      // Check if already exists
      const existing = await this.masterSkillsRepository.findOne({
        where: { standardizedName: skill.standardizedName }
      });

      if (!existing && skill.confidence > 0.7) {
        const masterSkill = this.masterSkillsRepository.create({
          standardizedName: skill.standardizedName,
          displayName: skill.standardizedName.charAt(0).toUpperCase() + skill.standardizedName.slice(1),
          category: skill.category,
          aliases: skill.aliases,
          relatedSkills: skill.relatedSkills,
          popularityScore: 1,
          isActive: true,
          createdBy: 'ai_standardization',
        });

        await this.masterSkillsRepository.save(masterSkill);
      }
    } catch (error) {
      console.error('Failed to add skill to master dictionary:', error);
      // Don't throw - this is optional
    }
  }
}