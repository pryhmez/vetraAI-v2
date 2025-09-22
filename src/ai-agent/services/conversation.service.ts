import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChatSession } from '../entities/chat-session.entity';
import { ChatMessage, MessageRole, MessageType } from '../entities/chat-message.entity';

export interface ConversationContext {
  sessionId: string;
  lastQuery?: string;
  searchFilters?: any;
  candidateResults?: string[];
  conversationStage?: 'initial' | 'refining' | 'detailed' | 'concluded';
  userPreferences?: {
    preferredLocation?: string;
    preferredSkills?: string[];
    experienceRange?: { min: number; max: number };
    workMode?: string;
  };
  messageCount: number;
  lastActivity: Date;
}

@Injectable()
export class ConversationService {
  constructor(
    @InjectRepository(ChatSession)
    private chatSessionRepository: Repository<ChatSession>,
    @InjectRepository(ChatMessage)
    private chatMessageRepository: Repository<ChatMessage>,
  ) { }

  async createSession(userId?: string): Promise<ChatSession> {
    const session = this.chatSessionRepository.create({
      userId,
      sessionName: `Chat ${new Date().toISOString().split('T')[0]}`,
      currentContext: {
        conversationStage: 'initial',
      },
      isActive: true,
      lastActivity: new Date(),
    });

    return await this.chatSessionRepository.save(session);
  }

  async getSession(sessionId: string): Promise<ChatSession | null> {
    return await this.chatSessionRepository.findOne({
      where: { id: sessionId, isActive: true },
      relations: ['messages'],
    });
  }

  async getConversationContext(sessionId: string): Promise<ConversationContext | null> {
    const session = await this.getSession(sessionId);
    if (!session) return null;

    const messageCount = await this.chatMessageRepository.count({
      where: { sessionId }
    });

    return {
      sessionId,
      lastQuery: session.currentContext?.lastQuery,
      searchFilters: session.currentContext?.searchFilters,
      candidateResults: session.currentContext?.candidateResults,
      conversationStage: (session.currentContext?.conversationStage as 'initial' | 'refining' | 'detailed' | 'concluded') || 'initial',
      userPreferences: session.currentContext?.userPreferences,
      messageCount,
      lastActivity: session.lastActivity,
    };
  }

  async updateConversationContext(sessionId: string, updates: Partial<ConversationContext>): Promise<void> {
    const session = await this.getSession(sessionId);
    if (!session) return;

    const updatedContext = {
      ...session.currentContext,
      ...updates,
    };

    await this.chatSessionRepository.update(sessionId, {
      currentContext: updatedContext,
      lastActivity: new Date(),
    });
  }

  async addMessage(
    sessionId: string,
    role: MessageRole,
    content: string,
    type: MessageType = MessageType.QUERY,
    metadata?: any,
    candidateResults?: string[],
    processingTime?: number
  ): Promise<ChatMessage> {
    const message = this.chatMessageRepository.create({
      sessionId,
      role,
      type,
      content,
      metadata,
      candidateResults,
      processingTime,
    });

    const savedMessage = await this.chatMessageRepository.save(message);

    // Update session last activity
    await this.chatSessionRepository.update(sessionId, {
      lastActivity: new Date(),
    });

    return savedMessage;
  }

  async getRecentMessages(sessionId: string, limit: number = 10): Promise<ChatMessage[]> {
    return await this.chatMessageRepository.find({
      where: { sessionId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getConversationHistory(sessionId: string): Promise<ChatMessage[]> {
    return await this.chatMessageRepository.find({
      where: { sessionId },
      order: { createdAt: 'ASC' },
    });
  }

  async endSession(sessionId: string): Promise<void> {
    await this.chatSessionRepository.update(sessionId, {
      isActive: false,
    });
  }

  async getUserSessions(userId: string, limit: number = 20): Promise<ChatSession[]> {
    return await this.chatSessionRepository.find({
      where: { userId, isActive: true },
      order: { lastActivity: 'DESC' },
      take: limit,
    });
  }

  async cleanupOldSessions(daysOld: number = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await this.chatSessionRepository
      .createQueryBuilder()
      .update(ChatSession)
      .set({ isActive: false })
      .where('lastActivity < :cutoffDate', { cutoffDate })
      .execute();

    return result.affected || 0;
  }

  // Helper method to determine conversation stage based on message history
  async determineConversationStage(sessionId: string): Promise<'initial' | 'refining' | 'detailed' | 'concluded'> {
    const messageCount = await this.chatMessageRepository.count({
      where: { sessionId }
    });

    const recentMessages = await this.getRecentMessages(sessionId, 5);
    const hasResults = recentMessages.some(msg => msg.candidateResults && msg.candidateResults.length > 0);

    if (messageCount <= 2) return 'initial';
    if (messageCount <= 6 && hasResults) return 'refining';
    if (messageCount <= 10) return 'detailed';
    return 'concluded';
  }

  // Helper method to extract user preferences from conversation history
  async extractUserPreferences(sessionId: string): Promise<any> {
    const messages = await this.getConversationHistory(sessionId);
    const preferences: any = {
      preferredLocation: null,
      preferredSkills: [],
      experienceRange: null,
      workMode: null,
    };

    // Analyze messages to extract preferences
    messages.forEach(message => {
      if (message.role === MessageRole.USER) {
        const content = message.content.toLowerCase();

        // Extract location preferences
        if (content.includes('lagos')) preferences.preferredLocation = 'Lagos';
        if (content.includes('enugu')) preferences.preferredLocation = 'Enugu';
        if (content.includes('abuja')) preferences.preferredLocation = 'Abuja';

        // Extract work mode preferences
        if (content.includes('remote')) preferences.workMode = 'remote';
        if (content.includes('hybrid')) preferences.workMode = 'hybrid';
        if (content.includes('onsite') || content.includes('office')) preferences.workMode = 'onsite';

        // Extract skill preferences from metadata if available
        if (message.metadata?.queryAnalysis?.skills) {
          preferences.preferredSkills.push(...message.metadata.queryAnalysis.skills);
        }
      }
    });

    // Deduplicate skills
    preferences.preferredSkills = [...new Set(preferences.preferredSkills)];

    return preferences;
  }

  // Method to generate conversation summary
  async generateConversationSummary(sessionId: string): Promise<string> {
    const messages = await this.getConversationHistory(sessionId);
    const context = await this.getConversationContext(sessionId);

    const userMessages = messages.filter(msg => msg.role === MessageRole.USER);
    const totalCandidates = new Set(
      messages.flatMap(msg => msg.candidateResults || [])
    ).size;

    return `Conversation with ${userMessages.length} user queries, ${totalCandidates} unique candidates discussed. Stage: ${context?.conversationStage}`;
  }
}