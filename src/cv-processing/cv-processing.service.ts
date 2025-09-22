import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { FileUploadService } from './services/file-upload.service';
import { TextExtractionService, ExtractionResult } from './services/text-extraction.service';
import { AIAnalysisService, CVAnalysisResult } from './services/ai-analysis.service';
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
      // Update status to processing
      await this.updateCVAnalysisStatus(cvAnalysis.id, ProcessingStatus.PROCESSING);

      // Step 1: Download CV from S3
      const fileBuffer = await this.fileUploadService.downloadFile(cvS3Key);

      // Step 2: Extract text from CV (determine content type from S3 key)
      const contentType = this.getContentTypeFromS3Key(cvS3Key);
      const fileName = this.getFileNameFromS3Key(cvS3Key);

      const extractionResult = await this.textExtractionService.extractTextFromBuffer(
        fileBuffer,
        contentType,
        fileName
      );

      // Step 3: Analyze CV with AI
      const aiAnalysis = await this.aiAnalysisService.analyzeCVText(
        extractionResult.text,
        fileName
      );

      // Step 4: Standardize skills
      const standardizedSkills = await this.skillStandardizationService.standardizeSkills({
        technical: aiAnalysis.skills.technical,
        soft: aiAnalysis.skills.soft,
        tools: aiAnalysis.skills.tools,
        frameworks: aiAnalysis.skills.frameworks,
      });

      // Step 5: Save all data to database
      await this.saveCVAnalysisData(cvAnalysis.id, {
        cvS3Key,
        extractionResult,
        aiAnalysis,
        standardizedSkills,
      });

      // Step 6: Update candidate profile
      await this.updateCandidateProfile(cvAnalysis.candidateId, aiAnalysis);

      // Step 7: Save normalized data (skills, experience, projects)
      await this.saveNormalizedData(cvAnalysis.candidateId, aiAnalysis, standardizedSkills);

      const processingTime = Date.now() - startTime;

      // Update final status
      await this.updateCVAnalysisStatus(cvAnalysis.id, ProcessingStatus.COMPLETED, processingTime);

      return {
        cvAnalysisId: cvAnalysis.id,
        status: ProcessingStatus.COMPLETED,
        extractedText: extractionResult.text,
        aiAnalysis,
        standardizedSkills,
        processingTime,
      };

    } catch (error) {
      // Update status to failed
      await this.updateCVAnalysisStatus(cvAnalysis.id, ProcessingStatus.FAILED, undefined, error.message);

      throw error;
    }
  }

  private async createInitialCVAnalysis(candidateId: string, cvS3Key: string): Promise<CVAnalysis> {
    const fileName = this.getFileNameFromS3Key(cvS3Key);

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
      extractedText: data.extractionResult.text,
      textExtractionConfidence: data.extractionResult.confidence,
      rawAiExtraction: data.aiAnalysis,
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
      aiModelUsed: 'gemini-pro',
      needsManualReview: data.aiAnalysis.confidenceScore < 0.7,
    };

    await this.cvAnalysisRepository.update(cvAnalysisId, updateData);
  }

  private async updateCandidateProfile(candidateId: string, aiAnalysis: CVAnalysisResult): Promise<void> {
    const updateData: Partial<Candidate> = {};

    // Update years of experience if not set or if AI analysis is more accurate
    if (aiAnalysis.yearsExperience > 0) {
      updateData.yearsExperience = aiAnalysis.yearsExperience;
    }

    // Update seniority level
    if (aiAnalysis.seniorityLevel) {
      updateData.seniorityLevel = aiAnalysis.seniorityLevel as any;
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

    // Update skills (legacy fields for backward compatibility)
    const allTechnicalSkills = [
      ...aiAnalysis.skills.technical,
      ...aiAnalysis.skills.frameworks,
      ...aiAnalysis.skills.tools,
    ];

    if (allTechnicalSkills.length > 0) {
      updateData.primarySkills = allTechnicalSkills;
    }

    if (aiAnalysis.skills.soft.length > 0) {
      updateData.softSkills = aiAnalysis.skills.soft;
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
    // Save skills
    await this.saveCandidateSkills(candidateId, standardizedSkills);

    // Save work experience
    await this.saveWorkExperience(candidateId, aiAnalysis.experience);

    // Save projects
    await this.saveProjects(candidateId, aiAnalysis.projects);
  }

  private async saveCandidateSkills(candidateId: string, standardizedSkills: SkillStandardizationResult): Promise<void> {
    // Clear existing skills for this candidate
    await this.candidateSkillRepository.delete({ candidateId });

    const skillsToSave: Partial<CandidateSkill>[] = [];

    // Process technical skills
    standardizedSkills.technicalSkills.forEach(skill => {
      skillsToSave.push({
        candidateId,
        skillName: skill.originalName,
        standardizedName: skill.standardizedName,
        skillCategory: skill.category,
        proficiencyLevel: ProficiencyLevel.INTERMEDIATE, // Default, could be enhanced
        isPrimarySkill: true,
        source: 'cv',
      });
    });

    // Process soft skills
    standardizedSkills.softSkills.forEach(skill => {
      skillsToSave.push({
        candidateId,
        skillName: skill.originalName,
        standardizedName: skill.standardizedName,
        skillCategory: SkillCategory.SOFT_SKILL,
        proficiencyLevel: ProficiencyLevel.INTERMEDIATE,
        isPrimarySkill: false,
        source: 'cv',
      });
    });

    // Process tools and frameworks
    [...standardizedSkills.tools, ...standardizedSkills.frameworks].forEach(skill => {
      skillsToSave.push({
        candidateId,
        skillName: skill.originalName,
        standardizedName: skill.standardizedName,
        skillCategory: skill.category,
        proficiencyLevel: ProficiencyLevel.INTERMEDIATE,
        isPrimarySkill: false,
        source: 'cv',
      });
    });

    if (skillsToSave.length > 0) {
      await this.candidateSkillRepository.save(skillsToSave);
    }
  }

  private async saveWorkExperience(candidateId: string, experiences: CVAnalysisResult['experience']): Promise<void> {
    // Clear existing work experience for this candidate
    await this.workExperienceRepository.delete({ candidateId });

    if (!experiences || experiences.length === 0) return;

    const experiencesToSave: Partial<WorkExperience>[] = experiences.map(exp => ({
      candidateId,
      companyName: exp.company,
      positionTitle: exp.position,
      startDate: this.parseDate(exp.startDate),
      endDate: exp.endDate?.toLowerCase() === 'present' ? undefined : this.parseDate(exp.endDate),
      isCurrent: exp.endDate?.toLowerCase() === 'present',
      employmentType: EmploymentType.FULL_TIME, // Default
      responsibilities: exp.responsibilities,
      achievements: exp.achievements,
      technologiesUsed: exp.technologies,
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
}