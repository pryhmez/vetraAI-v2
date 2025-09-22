import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { FileUploadService } from './services/file-upload.service';
import { TextExtractionService, ExtractionResult } from './services/text-extraction.service';
import { AIAnalysisService } from './services/ai-analysis.service';
import { CVAnalysisResult } from '../llm/interfaces/llm-provider.interface';
import { SkillStandardizationService, SkillStandardizationResult } from './services/skill-standardization.service';
import { CVAnalysis, ProcessingStatus } from '../cv-analysis/entities/cv-analysis.entity';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CandidateSkill, SkillCategory, ProficiencyLevel } from '../candidate/entities/candidate-skill.entity';
import { WorkExperience, EmploymentType } from '../candidate/entities/work-experience.entity';
import { Project, ProjectType, ProjectStatus } from '../candidate/entities/project.entity';

export interface CVProcessingRequest {
  candidateId: string;
  cvS3Key: string;
  processAsync?: boolean;
}

export interface CVProcessingResult {
  cvAnalysisId: number;
  status: ProcessingStatus;
  extractedText?: string;
  aiAnalysis?: CVAnalysisResult;
  standardizedSkills?: SkillStandardizationResult;
  processingTime?: number;
  error?: string;
}

@Injectable()
export class CVProcessingService {
  constructor(
    @InjectRepository(CVAnalysis)
    private cvAnalysisRepository: Repository<CVAnalysis>,
    @InjectRepository(Candidate)
    private candidateRepository: Repository<Candidate>,
    @InjectRepository(CandidateSkill)
    private candidateSkillRepository: Repository<CandidateSkill>,
    @InjectRepository(WorkExperience)
    private workExperienceRepository: Repository<WorkExperience>,
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
    private fileUploadService: FileUploadService,
    private textExtractionService: TextExtractionService,
    private aiAnalysisService: AIAnalysisService,
    private skillStandardizationService: SkillStandardizationService,
    @InjectQueue('cv-processing') private cvProcessingQueue: Queue,
  ) { }

  async processCV(request: CVProcessingRequest): Promise<CVProcessingResult> {
    const startTime = Date.now();

    try {
      // Verify candidate exists
      const candidate = await this.candidateRepository.findOne({
        where: { id: request.candidateId }
      });

      if (!candidate) {
        throw new NotFoundException(`Candidate with ID ${request.candidateId} not found`);
      }

      // Create initial CV analysis record
      const cvAnalysis = await this.createInitialCVAnalysis(request.candidateId, request.cvS3Key);

      if (request.processAsync) {
        // Add to queue for background processing
        await this.cvProcessingQueue.add('process-cv', {
          cvAnalysisId: cvAnalysis.id,
          candidateId: request.candidateId,
          cvS3Key: request.cvS3Key,
        });

        return {
          cvAnalysisId: cvAnalysis.id,
          status: ProcessingStatus.PENDING,
        };
      } else {
        // Process synchronously
        return await this.processCVSync(cvAnalysis, request.cvS3Key, startTime);
      }
    } catch (error) {
      throw new BadRequestException(`CV processing failed: ${error.message}`);
    }
  }

  async processCVSync(cvAnalysis: CVAnalysis, cvS3Key: string, startTime: number): Promise<CVProcessingResult> {
    try {
      console.log(`🔄 Starting CV processing for analysis ID: ${cvAnalysis.id}, S3 Key: ${cvS3Key}`);

      // Update status to processing
      await this.updateCVAnalysisStatus(cvAnalysis.id, ProcessingStatus.PROCESSING);

      // Step 1: Download CV from S3
      console.log(`📥 Downloading CV from S3: ${cvS3Key}`);
      const fileBuffer = await this.fileUploadService.downloadFile(cvS3Key);
      console.log(`✅ Downloaded CV successfully, size: ${fileBuffer.length} bytes`);

      // Step 2: Extract text from CV (determine content type from S3 key)
      const contentType = this.getContentTypeFromS3Key(cvS3Key);
      const fileName = this.getFileNameFromS3Key(cvS3Key);
      console.log(`📄 Extracting text from ${fileName} (${contentType})`);

      const extractionResult = await this.textExtractionService.extractTextFromBuffer(
        fileBuffer,
        contentType,
        fileName
      );
      console.log(`✅ Text extraction completed, extracted ${extractionResult.text.length} characters, confidence: ${extractionResult.confidence}`);
      console.log(`📝 First 200 chars of extracted text: ${extractionResult.text.substring(0, 200)}...`);

      // Step 3: Analyze CV with AI
      console.log(`🤖 Starting AI analysis for ${fileName}`);
      const aiAnalysis = await this.aiAnalysisService.analyzeCVText(
        extractionResult.text,
        fileName
      );
      console.log(`✅ AI analysis completed for ${aiAnalysis.personalInfo.name || 'Unknown'}`);
      console.log(`📊 AI Analysis Summary: ${aiAnalysis.yearsExperience} years, ${aiAnalysis.skills.length} technical skills`);
      console.log(`💡 AI Generated Summary: ${aiAnalysis.experienceSummary?.substring(0, 100)}...`);

      // Step 4: Create standardized skills from AI analysis (skills already standardized by AI)
      console.log(`✅ Skills already standardized by AI: ${aiAnalysis.skills.join(', ')}`);
      const standardizedSkills = this.createStandardizedSkillsFromAI(aiAnalysis);
      console.log(`✅ Total skills processed: ${standardizedSkills.searchableSkills.length} skills`);

      // Step 5: Save all data to database
      console.log(`💾 Saving CV analysis data to database...`);
      await this.saveCVAnalysisData(cvAnalysis.id, {
        cvS3Key,
        extractionResult,
        aiAnalysis,
        standardizedSkills,
      });
      console.log(`✅ CV analysis data saved successfully`);

      // Step 6: Update candidate profile
      console.log(`👤 Updating candidate profile...`);
      await this.updateCandidateProfile(cvAnalysis.candidateId, aiAnalysis);
      console.log(`✅ Candidate profile updated`);

      // Step 7: Save normalized data (skills, experience, projects)
      console.log(`📋 Saving normalized data (skills, experience, projects)...`);
      await this.saveNormalizedData(cvAnalysis.candidateId, aiAnalysis, standardizedSkills);
      console.log(`✅ Normalized data saved`);

      const processingTime = Date.now() - startTime;
      console.log(`⏱️ Total processing time: ${processingTime}ms`);

      // Update final status
      await this.updateCVAnalysisStatus(cvAnalysis.id, ProcessingStatus.COMPLETED, processingTime);
      console.log(`🎉 CV processing completed successfully for analysis ID: ${cvAnalysis.id}`);

      return {
        cvAnalysisId: cvAnalysis.id,
        status: ProcessingStatus.COMPLETED,
        extractedText: extractionResult.text,
        aiAnalysis,
        standardizedSkills,
        processingTime,
      };

    } catch (error) {
      console.error(`❌ CV processing failed for analysis ID: ${cvAnalysis.id}`, error);

      // Update status to failed
      await this.updateCVAnalysisStatus(cvAnalysis.id, ProcessingStatus.FAILED, undefined, error.message);

      throw error;
    }
  }

  private async createInitialCVAnalysis(candidateId: string, cvS3Key: string): Promise<CVAnalysis> {
    // Check if CV analysis already exists for this candidate
    const existingAnalysis = await this.cvAnalysisRepository.findOne({
      where: { candidateId }
    });

    if (existingAnalysis) {
      console.log(`📋 Found existing CV analysis for candidate ${candidateId}, analysis ID: ${existingAnalysis.id}`);
      // Update the existing analysis with new CV S3 key if different
      if (existingAnalysis.cvUrl !== cvS3Key) {
        existingAnalysis.cvUrl = cvS3Key;
        existingAnalysis.cvFileName = this.getFileNameFromS3Key(cvS3Key);
        existingAnalysis.processingStatus = ProcessingStatus.PENDING;
        return await this.cvAnalysisRepository.save(existingAnalysis);
      }
      return existingAnalysis;
    }

    // Create new CV analysis
    const fileName = this.getFileNameFromS3Key(cvS3Key);
    console.log(`🆕 Creating new CV analysis for candidate ${candidateId}`);

    const cvAnalysis = this.cvAnalysisRepository.create({
      candidateId,
      cvUrl: cvS3Key,
      cvFileName: fileName,
      processingStatus: ProcessingStatus.PENDING,
    });

    return await this.cvAnalysisRepository.save(cvAnalysis);
  }

  private async updateCVAnalysisStatus(
    id: number,
    status: ProcessingStatus,
    processingTime?: number,
    error?: string
  ): Promise<void> {
    const updateData: Partial<CVAnalysis> = { processingStatus: status };

    if (processingTime) {
      updateData.aiProcessingTime = processingTime;
    }

    if (error) {
      updateData.processingError = error;
    }

    await this.cvAnalysisRepository.update(id, updateData);
  }

  private async saveCVAnalysisData(cvAnalysisId: number, data: {
    cvS3Key: string;
    extractionResult: ExtractionResult;
    aiAnalysis: CVAnalysisResult;
    standardizedSkills: SkillStandardizationResult;
  }): Promise<void> {
    const updateData: Partial<CVAnalysis> = {
      cvUrl: data.cvS3Key,
      extractedText: undefined, // Null this field as requested to avoid blocking pgAdmin view
      textExtractionConfidence: data.extractionResult.confidence,

      // Populate individual fields for efficient querying (VetraAI approach)
      skills: data.aiAnalysis.skills,
      softSkills: data.aiAnalysis.softSkills,
      experienceSummary: data.aiAnalysis.experienceSummary,
      education: data.aiAnalysis.education,
      certifications: data.aiAnalysis.certifications,
      yearsExperience: data.aiAnalysis.yearsExperience,
      workExperience: data.aiAnalysis.workExperience,
      projects: data.aiAnalysis.projects,
      achievements: data.aiAnalysis.achievements,
      leadershipExperience: data.aiAnalysis.leadershipExperience,

      // Keep structured skills for advanced querying
      standardizedSkills: {
        technical_skills: data.standardizedSkills.technicalSkills.map(skill => ({
          skill: skill.originalName,
          standardized_name: skill.standardizedName,
          category: skill.category,
          proficiency: 'intermediate',
          years_experience: undefined,
        })),
        soft_skills: data.standardizedSkills.softSkills.map(skill => ({
          skill: skill.originalName,
          standardized_name: skill.standardizedName,
        })),
        tools: data.standardizedSkills.tools.map(skill => ({
          skill: skill.originalName,
          standardized_name: skill.standardizedName,
          category: skill.category,
        })),
      },
      searchableSkills: data.standardizedSkills.searchableSkills,
      confidenceScore: data.aiAnalysis.confidenceScore,
      aiModelUsed: 'gemini-2.0-flash',
      needsManualReview: data.aiAnalysis.confidenceScore < 0.7,
      rawJson: data.aiAnalysis, // Store full analysis for debugging
    };

    await this.cvAnalysisRepository.update(cvAnalysisId, updateData);
  }

  private async updateCandidateProfile(candidateId: string, aiAnalysis: CVAnalysisResult): Promise<void> {
    const updateData: Partial<Candidate> = {};

    // Update years of experience if not set or if AI analysis is more accurate
    if (aiAnalysis.yearsExperience > 0) {
      updateData.yearsExperience = aiAnalysis.yearsExperience;
    }

    // Update location if found and not set
    if (aiAnalysis.personalInfo.location?.country) {
      updateData.country = aiAnalysis.personalInfo.location.country;
    }
    if (aiAnalysis.personalInfo.location?.state) {
      updateData.state = aiAnalysis.personalInfo.location.state;
    }
    if (aiAnalysis.personalInfo.location?.city) {
      updateData.city = aiAnalysis.personalInfo.location.city;
    }

    // Update primary skills (VetraAI approach - use technical skills directly)
    if (aiAnalysis.skills && aiAnalysis.skills.length > 0) {
      updateData.primarySkills = aiAnalysis.skills;
    }

    // Update soft skills
    if (aiAnalysis.softSkills && aiAnalysis.softSkills.length > 0) {
      updateData.softSkills = aiAnalysis.softSkills;
    }

    if (Object.keys(updateData).length > 0) {
      await this.candidateRepository.update(candidateId, updateData);
    }
  }

  private async saveNormalizedData(
    candidateId: string,
    aiAnalysis: CVAnalysisResult,
    standardizedSkills: SkillStandardizationResult
  ): Promise<void> {
    // Save skills (VetraAI approach - use AI analysis directly)
    await this.saveCandidateSkills(candidateId, aiAnalysis);

    // Save work experience
    await this.saveWorkExperience(candidateId, aiAnalysis.workExperience);

    // Save projects
    await this.saveProjects(candidateId, aiAnalysis.projects);
  }

  private async saveCandidateSkills(candidateId: string, aiAnalysis: CVAnalysisResult): Promise<void> {
    // Clear existing skills for this candidate
    await this.candidateSkillRepository.delete({ candidateId });

    const skillsToSave: Partial<CandidateSkill>[] = [];

    // Process technical skills (VetraAI approach - direct from AI analysis)
    aiAnalysis.skills.forEach(skillName => {
      skillsToSave.push({
        candidateId,
        skillName: skillName,
        standardizedName: skillName.toLowerCase(),
        skillCategory: this.mapTechnicalSkillToCategory(skillName),
        proficiencyLevel: ProficiencyLevel.INTERMEDIATE,
        isPrimarySkill: true,
        source: 'cv',
      });
    });

    // Process soft skills
    aiAnalysis.softSkills.forEach(skillName => {
      skillsToSave.push({
        candidateId,
        skillName: skillName,
        standardizedName: skillName.toLowerCase(),
        skillCategory: SkillCategory.SOFT_SKILL,
        proficiencyLevel: ProficiencyLevel.INTERMEDIATE,
        isPrimarySkill: false,
        source: 'cv',
      });
    });

    if (skillsToSave.length > 0) {
      await this.candidateSkillRepository.save(skillsToSave);
    }
  }

  private async saveWorkExperience(candidateId: string, experiences: CVAnalysisResult['workExperience']): Promise<void> {
    // Clear existing work experience for this candidate
    await this.workExperienceRepository.delete({ candidateId });

    if (!experiences || experiences.length === 0) return;

    const experiencesToSave: Partial<WorkExperience>[] = experiences.map(exp => ({
      candidateId,
      companyName: exp.company || 'Unknown Company',
      positionTitle: exp.position || 'Unknown Position',
      startDate: this.parseDate(exp.startDate),
      endDate: exp.endDate?.toLowerCase() === 'present' ? undefined : this.parseDate(exp.endDate),
      isCurrent: exp.endDate?.toLowerCase() === 'present',
      employmentType: EmploymentType.FULL_TIME, // Default
      responsibilities: exp.responsibilities || [],
      achievements: exp.achievements || [],
      technologiesUsed: exp.technologies || [],
      source: 'cv',
    }));

    await this.workExperienceRepository.save(experiencesToSave);
  }

  private async saveProjects(candidateId: string, projects: CVAnalysisResult['projects']): Promise<void> {
    // Clear existing projects for this candidate
    await this.projectRepository.delete({ candidateId });

    if (!projects || projects.length === 0) return;

    const projectsToSave: Partial<Project>[] = projects.map(proj => ({
      candidateId,
      projectName: proj.name,
      projectDescription: proj.description,
      projectType: ProjectType.PROFESSIONAL, // Default
      status: ProjectStatus.COMPLETED, // Default
      technologiesUsed: proj.technologies,
      githubUrl: proj.url,
      source: 'cv',
    }));

    await this.projectRepository.save(projectsToSave);
  }

  private parseDate(dateString?: string): Date | undefined {
    if (!dateString) return undefined;

    try {
      // Try to parse various date formats
      const date = new Date(dateString);
      return isNaN(date.getTime()) ? undefined : date;
    } catch {
      return undefined;
    }
  }

  private getContentTypeFromS3Key(s3Key: string): string {
    const extension = s3Key.split('.').pop()?.toLowerCase();

    switch (extension) {
      case 'pdf':
        return 'application/pdf';
      case 'doc':
        return 'application/msword';
      case 'docx':
        return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      default:
        return 'application/pdf'; // Default to PDF
    }
  }

  private getFileNameFromS3Key(s3Key: string): string {
    return s3Key.split('/').pop() || 'cv.pdf';
  }

  async getCVAnalysisStatus(cvAnalysisId: number): Promise<CVAnalysis> {
    const cvAnalysis = await this.cvAnalysisRepository.findOne({
      where: { id: cvAnalysisId },
      relations: ['candidate'],
    });

    if (!cvAnalysis) {
      throw new NotFoundException(`CV analysis with ID ${cvAnalysisId} not found`);
    }

    return cvAnalysis;
  }

  async reprocessCV(cvAnalysisId: number): Promise<CVProcessingResult> {
    const cvAnalysis = await this.getCVAnalysisStatus(cvAnalysisId);

    if (!cvAnalysis.cvUrl) {
      throw new BadRequestException('No CV file found for reprocessing');
    }

    return await this.processCVSync(cvAnalysis, cvAnalysis.cvUrl, Date.now());
  }

  private createStandardizedSkillsFromAI(aiAnalysis: any): any {
    // Create standardized skills structure from AI analysis (VetraAI approach)
    const allSkills = [
      ...aiAnalysis.skills,
      ...aiAnalysis.softSkills
    ];

    return {
      technicalSkills: aiAnalysis.skills.map((skill: string) => ({
        originalName: skill,
        standardizedName: skill.toLowerCase(),
        category: this.mapTechnicalSkillToCategory(skill),
        aliases: [],
        relatedSkills: [],
        confidence: 0.9
      })),
      softSkills: aiAnalysis.softSkills.map((skill: string) => ({
        originalName: skill,
        standardizedName: skill.toLowerCase(),
        category: SkillCategory.SOFT_SKILL,
        aliases: [],
        relatedSkills: [],
        confidence: 0.9
      })),
      tools: [], // Simplified - tools are included in main skills array
      frameworks: [], // Simplified - frameworks are included in main skills array
      searchableSkills: allSkills.map(skill => skill.toLowerCase())
    };
  }

  private mapTechnicalSkillToCategory(skill: string): SkillCategory {
    const skillLower = skill.toLowerCase();

    // Programming languages
    const programmingLanguages = ['javascript', 'python', 'java', 'typescript', 'c', 'c++', 'c#', 'go', 'rust', 'php', 'ruby', 'swift', 'kotlin', 'scala', 'r', 'matlab', 'sql'];
    if (programmingLanguages.includes(skillLower)) {
      return SkillCategory.PROGRAMMING_LANGUAGE;
    }

    // Databases
    const databases = ['postgresql', 'mysql', 'mongodb', 'redis', 'sqlite', 'oracle', 'cassandra', 'dynamodb', 'cosmosdb'];
    if (databases.includes(skillLower)) {
      return SkillCategory.DATABASE;
    }

    // Cloud platforms
    const cloudPlatforms = ['aws', 'azure', 'gcp', 'google cloud', 'amazon web services', 'microsoft azure'];
    if (cloudPlatforms.includes(skillLower)) {
      return SkillCategory.CLOUD_PLATFORM;
    }

    // Default to programming language for technical skills
    return SkillCategory.PROGRAMMING_LANGUAGE;
  }

  private mapToolToCategory(skill: string): SkillCategory {
    const skillLower = skill.toLowerCase();

    // DevOps tools
    const devopsTools = ['docker', 'kubernetes', 'jenkins', 'git', 'terraform', 'ansible', 'chef', 'puppet', 'gitlab', 'github'];
    if (devopsTools.includes(skillLower)) {
      return SkillCategory.DEVOPS_TOOL;
    }

    // Design tools
    const designTools = ['figma', 'sketch', 'photoshop', 'illustrator', 'xd', 'invision'];
    if (designTools.includes(skillLower)) {
      return SkillCategory.DESIGN_TOOL;
    }

    // Marketing tools
    const marketingTools = ['google ads', 'facebook ads', 'hubspot', 'salesforce', 'mailchimp', 'power bi', 'tableau'];
    if (marketingTools.includes(skillLower)) {
      return SkillCategory.MARKETING_TOOL;
    }

    // Default to devops tool
    return SkillCategory.DEVOPS_TOOL;
  }

  private mapFrameworkToCategory(skill: string): SkillCategory {
    const skillLower = skill.toLowerCase();

    // Frontend frameworks
    const frontendFrameworks = ['react', 'vue', 'angular', 'svelte', 'ember', 'backbone'];
    if (frontendFrameworks.includes(skillLower)) {
      return SkillCategory.FRONTEND_FRAMEWORK;
    }

    // Backend frameworks
    const backendFrameworks = ['express', 'django', 'flask', 'spring', 'laravel', 'rails', 'nestjs', 'fastapi'];
    if (backendFrameworks.includes(skillLower)) {
      return SkillCategory.BACKEND_FRAMEWORK;
    }

    // Default to frontend framework
    return SkillCategory.FRONTEND_FRAMEWORK;
  }
}