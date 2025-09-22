import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AIAgentService } from './ai-agent.service';
import { AIAgentController } from './ai-agent.controller';
import { QueryProcessingService } from './services/query-processing.service';
import { SkillExpansionService } from './services/skill-expansion.service';
import { ConversationService } from './services/conversation.service';
import { ResponseGenerationService } from './services/response-generation.service';
import { CandidateEvaluationService } from './services/candidate-evaluation.service';
import { CandidateModule } from '../candidate/candidate.module';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CandidateSkill } from '../candidate/entities/candidate-skill.entity';
import { WorkExperience } from '../candidate/entities/work-experience.entity';
import { Project } from '../candidate/entities/project.entity';
import { MasterSkillsDictionary } from '../candidate/entities/master-skills-dictionary.entity';
import { CVAnalysis } from '../cv-analysis/entities/cv-analysis.entity';
import { ChatSession } from './entities/chat-session.entity';
import { ChatMessage } from './entities/chat-message.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Candidate,
      CandidateSkill,
      WorkExperience,
      Project,
      MasterSkillsDictionary,
      CVAnalysis,
      ChatSession,
      ChatMessage,
    ]),
    CandidateModule, // Import CandidateModule to access CandidateService
  ],
  controllers: [AIAgentController],
  providers: [
    AIAgentService,
    QueryProcessingService,
    SkillExpansionService,
    ConversationService,
    ResponseGenerationService,
    CandidateEvaluationService,
  ],
  exports: [AIAgentService],
})
export class AIAgentModule { }