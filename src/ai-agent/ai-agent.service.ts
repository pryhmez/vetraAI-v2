import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueryProcessingService, QueryAnalysis } from './services/query-processing.service';
import { SkillExpansionService } from './services/skill-expansion.service';
import { ConversationService, ConversationContext } from './services/conversation.service';
import { ResponseGenerationService, AIResponse, CandidateResult } from './services/response-generation.service';
import { CandidateService, CandidateSearchFilters } from '../candidate/candidate.service';
import { Candidate } from '../candidate/entities/candidate.entity';
import { ChatSession } from './entities/chat-session.entity';
import { MessageRole, MessageType } from './entities/chat-message.entity';

export interface ChatRequest {
  message: string;
  sessionId?: string;
  userId?: string;
}

export interface ChatResponse {
  sessionId: string;
  message: string;
  candidates: CandidateResult[];
  followUpQuestions: string[];
  suggestedFilters: any;
  conversationStage: string;
  metadata: {
    queryAnalysis: QueryAnalysis;
    totalCandidatesFound: number;
    processingTime: number;
    confidence: number;
  };
}

@Injectable()
export class AIAgentService {
  constructor(
    private queryProcessingService: QueryProcessingService,
    private skillExpansionService: SkillExpansionService,
    private conversationService: ConversationService,
    private responseGenerationService: ResponseGenerationService,
    private candidateService: CandidateService,
    @InjectRepository(Candidate)
    private candidateRepository: Repository<Candidate>,
  ) { }

  async processChat(request: ChatRequest): Promise<ChatResponse> {
    const startTime = Date.now();

    try {
      // Step 1: Get or create chat session
      let session: ChatSession;
      let conversationContext: ConversationContext | null = null;

      if (request.sessionId) {
        const existingSession = await this.conversationService.getSession(request.sessionId);
        if (!existingSession) {
          throw new NotFoundException(`Chat session ${request.sessionId} not found`);
        }
        session = existingSession;
        conversationContext = await this.conversationService.getConversationContext(request.sessionId);
      } else {
        session = await this.conversationService.createSession(request.userId);
      }

      // Step 2: Add user message to conversation
      await this.conversationService.addMessage(
        session.id,
        MessageRole.USER,
        request.message,
        MessageType.QUERY
      );

      // Step 3: Analyze the query
      const queryAnalysis = await this.queryProcessingService.analyzeQuery(
        request.message,
        conversationContext || undefined
      );

      // Step 4: Expand skills based on job title and extracted skills
      const expandedSkills = await this.skillExpansionService.expandSkills(
        queryAnalysis.jobTitle || '',
        queryAnalysis.skills || []
      );

      // Step 5: Search for candidates
      const candidates = await this.searchCandidates(queryAnalysis, expandedSkills);

      // Step 6: Convert candidates to result format
      const candidateResults = this.mapCandidatesToResults(candidates);

      // Step 7: Generate AI response
      const aiResponse = await this.responseGenerationService.generateResponse(
        queryAnalysis,
        candidateResults,
        conversationContext || undefined
      );

      const processingTime = Date.now() - startTime;
      aiResponse.metadata.processingTime = processingTime;

      // Step 8: Add AI response to conversation
      await this.conversationService.addMessage(
        session.id,
        MessageRole.ASSISTANT,
        aiResponse.message,
        MessageType.RESPONSE,
        {
          queryAnalysis,
          candidateResults: candidateResults.slice(0, 5),
          followUpQuestions: aiResponse.followUpQuestions,
          suggestedFilters: aiResponse.suggestedFilters,
        },
        candidateResults.map(c => c.id),
        processingTime
      );

      // Step 9: Update conversation context
      await this.conversationService.updateConversationContext(session.id, {
        lastQuery: request.message,
        searchFilters: this.buildSearchFilters(queryAnalysis, expandedSkills),
        candidateResults: candidateResults.map(c => c.id),
        conversationStage: aiResponse.conversationStage,
      });

      // Step 10: Return response
      return {
        sessionId: session.id,
        message: aiResponse.message,
        candidates: candidateResults.slice(0, 10), // Limit to top 10 for response
        followUpQuestions: aiResponse.followUpQuestions,
        suggestedFilters: aiResponse.suggestedFilters,
        conversationStage: aiResponse.conversationStage,
        metadata: {
          queryAnalysis,
          totalCandidatesFound: candidateResults.length,
          processingTime,
          confidence: aiResponse.confidence,
        },
      };

    } catch (error) {
      console.error('Chat processing failed:', error);
      throw error;
    }
  }

  private async searchCandidates(queryAnalysis: QueryAnalysis, expandedSkills: string[]): Promise<any[]> {
    // Build search filters from query analysis
    const searchFilters: CandidateSearchFilters = {};

    // Skills filter
    if (expandedSkills.length > 0) {
      searchFilters.skills = expandedSkills;
    }

    // Location filter
    if (queryAnalysis.location?.country || queryAnalysis.location?.state || queryAnalysis.location?.city) {
      searchFilters.location = {
        country: queryAnalysis.location.country,
        state: queryAnalysis.location.state,
        city: queryAnalysis.location.city,
      };
    }

    // Experience filter
    if (queryAnalysis.experience?.minYears || queryAnalysis.experience?.maxYears) {
      searchFilters.experience = {
        minYears: queryAnalysis.experience.minYears,
        maxYears: queryAnalysis.experience.maxYears,
      };
    }

    // Seniority level filter
    if (queryAnalysis.experience?.level) {
      searchFilters.seniorityLevel = [queryAnalysis.experience.level as any];
    }

    // Work mode filter
    if (queryAnalysis.workMode && queryAnalysis.workMode !== 'any') {
      const workModeMap: { [key: string]: string[] } = {
        'remote': ['FULLTIME_REMOTE', 'PARTTIME_REMOTE'],
        'hybrid': ['FULLTIME_HYBRID', 'PARTTIME_HYBRID'],
        'onsite': ['FULLTIME_PHYSICAL', 'PARTTIME_PHYSICAL'],
      };

      if (workModeMap[queryAnalysis.workMode]) {
        searchFilters.workMode = workModeMap[queryAnalysis.workMode] as any;
      }
    }

    // Salary range filter
    if (queryAnalysis.salaryRange?.min || queryAnalysis.salaryRange?.max) {
      searchFilters.salaryRange = {
        min: queryAnalysis.salaryRange.min,
        max: queryAnalysis.salaryRange.max,
        currency: queryAnalysis.salaryRange.currency,
      };
    }

    // Use the enhanced search from candidate service
    return await this.candidateService.findWithFilters(searchFilters);
  }

  private mapCandidatesToResults(candidates: any[]): CandidateResult[] {
    return candidates.map(candidate => ({
      id: candidate.id,
      name: `${candidate.firstname} ${candidate.lastname}`,
      yearsExperience: candidate.yearsExperience,
      primarySkills: candidate.primarySkills || [],
      location: `${candidate.city ? candidate.city + ', ' : ''}${candidate.state}, ${candidate.country}`,
      seniorityLevel: candidate.seniorityLevel,
      matchScore: this.calculateMatchScore(candidate), // Simple scoring for now
      matchReason: this.generateMatchReason(candidate),
    }));
  }

  private calculateMatchScore(candidate: any): number {
    // Simple scoring algorithm - can be enhanced with more sophisticated matching
    let score = 50; // Base score

    // Experience scoring
    if (candidate.yearsExperience >= 5) score += 20;
    else if (candidate.yearsExperience >= 2) score += 10;

    // Skills scoring (based on number of skills)
    if (candidate.primarySkills && candidate.primarySkills.length >= 5) score += 15;
    else if (candidate.primarySkills && candidate.primarySkills.length >= 3) score += 10;

    // Seniority level scoring
    if (candidate.seniorityLevel === 'senior' || candidate.seniorityLevel === 'lead') score += 10;
    else if (candidate.seniorityLevel === 'mid') score += 5;

    // CV analysis scoring
    if (candidate.cvAnalysis) score += 5;

    return Math.min(100, score);
  }

  private generateMatchReason(candidate: any): string {
    const reasons: string[] = [];

    if (candidate.yearsExperience >= 5) {
      reasons.push(`${candidate.yearsExperience} years of experience`);
    }

    if (candidate.primarySkills && candidate.primarySkills.length > 0) {
      reasons.push(`Strong skills in ${candidate.primarySkills.slice(0, 2).join(' and ')}`);
    }

    if (candidate.seniorityLevel) {
      reasons.push(`${candidate.seniorityLevel} level professional`);
    }

    return reasons.join(', ') || 'Good overall match';
  }

  private buildSearchFilters(queryAnalysis: QueryAnalysis, expandedSkills: string[]): any {
    return {
      jobTitle: queryAnalysis.jobTitle,
      skills: expandedSkills,
      location: queryAnalysis.location,
      experience: queryAnalysis.experience,
      workMode: queryAnalysis.workMode,
      salaryRange: queryAnalysis.salaryRange,
    };
  }

  // Additional helper methods

  async getChatHistory(sessionId: string): Promise<any> {
    const messages = await this.conversationService.getConversationHistory(sessionId);
    return messages.map(msg => ({
      role: msg.role,
      content: msg.content,
      type: msg.type,
      createdAt: msg.createdAt,
      candidateResults: msg.candidateResults,
      metadata: msg.metadata,
    }));
  }

  async endChatSession(sessionId: string): Promise<void> {
    await this.conversationService.endSession(sessionId);
  }

  async getUserSessions(userId: string): Promise<ChatSession[]> {
    return await this.conversationService.getUserSessions(userId);
  }

  async getSkillSuggestions(query: string): Promise<string[]> {
    return await this.skillExpansionService.getSkillSuggestions(query);
  }

  // Method for handling follow-up questions
  async handleFollowUp(sessionId: string, followUpResponse: string): Promise<ChatResponse> {
    const context = await this.conversationService.getConversationContext(sessionId);
    if (!context) {
      throw new NotFoundException(`Chat session ${sessionId} not found`);
    }

    // Process the follow-up as a regular chat message but with enhanced context
    return await this.processChat({
      message: followUpResponse,
      sessionId,
    });
  }
}