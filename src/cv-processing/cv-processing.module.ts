import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { CVProcessingService } from './cv-processing.service';
import { CVProcessingController } from './cv-processing.controller';
import { FileUploadService } from './services/file-upload.service';
import { TextExtractionService } from './services/text-extraction.service';
import { AIAnalysisService } from './services/ai-analysis.service';
import { SkillStandardizationService } from './services/skill-standardization.service';
import { CVProcessingProcessor } from './processors/cv-processing.processor';
import { CVAnalysis } from '../cv-analysis/entities/cv-analysis.entity';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CandidateSkill } from '../candidate/entities/candidate-skill.entity';
import { WorkExperience } from '../candidate/entities/work-experience.entity';
import { Project } from '../candidate/entities/project.entity';
import { MasterSkillsDictionary } from '../candidate/entities/master-skills-dictionary.entity';
import { LLMModule } from '../llm/llm.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CVAnalysis,
      Candidate,
      CandidateSkill,
      WorkExperience,
      Project,
      MasterSkillsDictionary,
    ]),
    BullModule.registerQueue({
      name: 'cv-processing',
    }),
    LLMModule,
  ],
  controllers: [CVProcessingController],
  providers: [
    CVProcessingService,
    FileUploadService,
    TextExtractionService,
    AIAnalysisService,
    SkillStandardizationService,
    CVProcessingProcessor,
  ],
  exports: [CVProcessingService],
})
export class CVProcessingModule { }