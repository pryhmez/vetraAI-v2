import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueryProcessingService, QueryAnalysis } from './services/query-processing.service';
import { SkillExpansionService } from './services/skill-expansion.service';
import { ConversationService, ConversationContext } from './services/conversation.service';
import { ResponseGenerationService, AIResponse, CandidateResult } from './services/response-generation.service';
import { CandidateEvaluationService, CandidateProfile, EvaluationBatch } from './services/candidate-evaluation.service';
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
    candidatesEvaluated: number;
    averageMatchScore: number;
    processingTime: number;
    confidence: number;
    evaluationSummary?: string;
  };
}

@Injectable()
export class AIAgentService {
  constructor(
    private queryProcessingService: QueryProcessingService,
    private skillExpansionService: SkillExpansionService,
    private conversationService: ConversationService,
    private responseGenerationService: ResponseGenerationService,
    private candidateEvaluationService: CandidateEvaluationService,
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

      // Step 5: Pre-filter candidates from database (get top candidates for AI evaluation)
      const preFilteredCandidates = await this.preFilterCandidates(queryAnalysis, expandedSkills);

      // Step 6: Convert to candidate profiles for AI evaluation
      const candidateProfiles = this.mapCandidatesToProfiles(preFilteredCandidates);

      // Step 7: AI-powered candidate evaluation
      const evaluationBatch = await this.candidateEvaluationService.evaluateCandidates(
        queryAnalysis,
        candidateProfiles
      );

      // Step 8: Convert AI evaluations to result format
      const candidateResults = this.mapEvaluationsToResults(evaluationBatch.evaluations, preFilteredCandidates);

      // Step 9: Generate AI response with evaluation insights
      const aiResponse = await this.responseGenerationService.generateResponse(
        queryAnalysis,
        candidateResults,
        conversationContext || undefined,
        evaluationBatch
      );

      const processingTime = Date.now() - startTime;
      aiResponse.metadata.processingTime = processingTime;

      // Step 10: Add AI response to conversation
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
          evaluationSummary: evaluationBatch.batchSummary,
        },
        candidateResults.map(c => c.id),
        processingTime
      );

      // Step 11: Update conversation context
      await this.conversationService.updateConversationContext(session.id, {
        lastQuery: request.message,
        searchFilters: this.buildSearchFilters(queryAnalysis, expandedSkills),
        candidateResults: candidateResults.map(c => c.id),
        conversationStage: aiResponse.conversationStage,
      });

      // Step 12: Return response
      return {
        sessionId: session.id,
        message: aiResponse.message,
        candidates: candidateResults.slice(0, 10), // Limit to top 10 for response
        followUpQuestions: aiResponse.followUpQuestions,
        suggestedFilters: aiResponse.suggestedFilters,
        conversationStage: aiResponse.conversationStage,
        metadata: {
          queryAnalysis,
          totalCandidatesFound: preFilteredCandidates.length,
          candidatesEvaluated: evaluationBatch.totalProcessed,
          averageMatchScore: evaluationBatch.averageMatchScore,
          processingTime,
          confidence: aiResponse.confidence,
          evaluationSummary: evaluationBatch.batchSummary,
        },
      };

    } catch (error) {
      console.error('Chat processing failed:', error);
      throw error;
    }
  }


  //BYPASS BROKEN FILTERS - LET LLM HANDLE EVERYTHING
  private async preFilterCandidates(queryAnalysis: QueryAnalysis, expandedSkills: string[]): Promise<any[]> {
    console.log(`🚫 BYPASSING ALL BROKEN FILTERS - Getting candidates for LLM to handle`);
    console.log(`🎯 Query: ${queryAnalysis.jobTitle || 'Unknown role'}`);
    console.log(`🔧 Skills: ${expandedSkills.join(', ')}`);

    // FUCK THE BROKEN FILTERS - Just get candidates with pagination
    const candidates = await this.candidateService.findWithFilters({}, 1, 50); // Get first 50 candidates

    console.log(`📊 Retrieved ${candidates.length} candidates for LLM evaluation`);

    // Only filter out unavailable candidates
    const availableCandidates = candidates.filter(candidate =>
      candidate.availabilityStatus !== 'unavailable'
    );

    console.log(`✅ ${availableCandidates.length} available candidates - LLM will do ALL the matching`);

    return availableCandidates;
  }

  private mapCandidatesToProfiles(candidates: any[]): CandidateProfile[] {
    return candidates.map(candidate => ({
      id: candidate.id,
      name: `${candidate.firstname} ${candidate.lastname}`,
      yearsExperience: candidate.yearsExperience,
      seniorityLevel: candidate.seniorityLevel,
      location: `${candidate.city ? candidate.city + ', ' : ''}${candidate.state}, ${candidate.country}`,
      primarySkills: candidate.primarySkills || [],
      aiGeneratedSummary: candidate.cvAnalysis?.aiGeneratedSummary,
      keyStrengths: candidate.cvAnalysis?.keyStrengths,
      careerHighlights: candidate.cvAnalysis?.careerHighlights,
      workExperience: candidate.workExperiences,
      projects: candidate.projects,
      education: candidate.cvAnalysis?.education,
      availabilityStatus: candidate.availabilityStatus,
      preferredWorkMode: candidate.preferredWorkMode,
      salaryExpectation: {
        min: candidate.salaryExpectationMin,
        max: candidate.salaryExpectationMax,
        currency: candidate.salaryCurrency,
      },
    }));
  }

  private mapEvaluationsToResults(evaluations: any[], candidates: any[]): CandidateResult[] {
    return evaluations.map(evaluation => {
      const candidate = candidates.find(c => c.id === evaluation.candidateId);
      if (!candidate) {
        throw new Error(`Candidate ${evaluation.candidateId} not found in original list`);
      }

      return {
        id: candidate.id,
        name: `${candidate.firstname} ${candidate.lastname}`,
        yearsExperience: candidate.yearsExperience,
        primarySkills: candidate.primarySkills || [],
        location: `${candidate.city ? candidate.city + ', ' : ''}${candidate.state}, ${candidate.country}`,
        seniorityLevel: candidate.seniorityLevel,
        submissionId: candidate.submissionId, // Added for main service tracking
        matchScore: evaluation.matchScore, // AI-determined score
        matchReason: evaluation.matchReason, // AI-generated reason
        strengths: evaluation.strengths,
        concerns: evaluation.concerns,
        fitAssessment: evaluation.fitAssessment,
        aiConfidence: evaluation.aiConfidence,
      };
    });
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

  // Note: Follow-up messages are now handled by the main processChat method
  // Just include the sessionId in the request to continue the conversation

  // Configuration methods for candidate evaluation
  async getEvaluationLimits(): Promise<{ maxCandidates: number }> {
    return {
      maxCandidates: this.candidateEvaluationService.getMaxCandidatesLimit(),
    };
  }

  async updateEvaluationLimits(maxCandidates: number): Promise<{ message: string; maxCandidates: number }> {
    this.candidateEvaluationService.setMaxCandidatesLimit(maxCandidates);
    return {
      message: 'Evaluation limits updated successfully',
      maxCandidates: this.candidateEvaluationService.getMaxCandidatesLimit(),
    };
  }
}