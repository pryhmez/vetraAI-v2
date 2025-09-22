import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { QueryAnalysis } from './query-processing.service';
import { ConversationContext } from './conversation.service';

export interface CandidateResult {
  id: string;
  name: string;
  yearsExperience: number;
  primarySkills: string[];
  location: string;
  seniorityLevel?: string;
  submissionId?: string; // Added for main service tracking
  matchScore?: number;
  matchReason?: string;
  strengths?: string[];
  concerns?: string[];
  fitAssessment?: 'excellent' | 'good' | 'fair' | 'poor';
  aiConfidence?: number;
}

export interface AIResponse {
  message: string;
  candidates: CandidateResult[];
  followUpQuestions: string[];
  suggestedFilters: any;
  conversationStage: 'initial' | 'refining' | 'detailed' | 'concluded';
  confidence: number;
  metadata: {
    totalCandidatesFound: number;
    searchFilters: any;
    processingTime: number;
  };
}

@Injectable()
export class ResponseGenerationService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    }
  }

  async generateResponse(
    queryAnalysis: QueryAnalysis,
    candidates: CandidateResult[],
    conversationContext?: ConversationContext,
    evaluationBatch?: any
  ): Promise<AIResponse> {
    try {
      if (!this.model) {
        return this.fallbackResponse(queryAnalysis, candidates, conversationContext);
      }

      const prompt = this.buildResponsePrompt(queryAnalysis, candidates, conversationContext, evaluationBatch);
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const responseText = response.text();

      const aiResponse = this.parseAIResponse(responseText);
      return this.enhanceResponse(aiResponse, queryAnalysis, candidates, conversationContext, evaluationBatch);
    } catch (error) {
      console.error('Response generation failed:', error);
      return this.fallbackResponse(queryAnalysis, candidates, conversationContext);
    }
  }

  private buildResponsePrompt(
    queryAnalysis: QueryAnalysis,
    candidates: CandidateResult[],
    context?: ConversationContext,
    evaluationBatch?: any
  ): string {
    const contextInfo = context ? `
Conversation Context:
- Stage: ${context.conversationStage}
- Message Count: ${context.messageCount}
- Last Query: ${context.lastQuery || 'None'}
- User Preferences: ${JSON.stringify(context.userPreferences || {})}
` : '';

    const evaluationInfo = evaluationBatch ? `
AI Evaluation Summary:
- Total Evaluated: ${evaluationBatch.totalProcessed}
- Average Match Score: ${evaluationBatch.averageMatchScore}%
- Top Candidates (70+): ${evaluationBatch.topCandidatesCount}
- Summary: ${evaluationBatch.batchSummary}
` : '';

    const candidateInfo = candidates.length > 0 ? `
Found Candidates (${candidates.length}):
${candidates.slice(0, 5).map((c, i) => `
${i + 1}. ${c.name} - ${c.yearsExperience} years experience
   Skills: ${c.primarySkills.join(', ')}
   Location: ${c.location}
   AI Match Score: ${c.matchScore || 'N/A'}%
   Match Reason: ${c.matchReason || 'N/A'}
   Fit Assessment: ${c.fitAssessment || 'N/A'}
   ${c.strengths ? `Strengths: ${c.strengths.join(', ')}` : ''}
   ${c.concerns ? `Concerns: ${c.concerns.join(', ')}` : ''}
`).join('')}
${candidates.length > 5 ? `... and ${candidates.length - 5} more candidates` : ''}
` : 'No candidates found matching the criteria.';

    return `
You are Vetra AI, a friendly and helpful HR assistant. Generate a conversational response for this job search query.

User Query Analysis:
- Job Title: ${queryAnalysis.jobTitle || 'Not specified'}
- Skills: ${queryAnalysis.skills?.join(', ') || 'None specified'}
- Location: ${queryAnalysis.location?.state || 'Any'}, ${queryAnalysis.location?.country || 'Any'}
- Experience Level: ${queryAnalysis.experience?.level || 'Any'}
- Query Type: ${queryAnalysis.queryType}
- Confidence: ${queryAnalysis.confidence}

${contextInfo}

${evaluationInfo}

${candidateInfo}

Generate a response that:
1. Is friendly, conversational, and helpful
2. Summarizes the AI evaluation results naturally
3. Highlights top candidates with AI-determined strengths and fit assessment
4. Mentions specific match scores and reasons from AI evaluation
5. Asks relevant follow-up questions to refine the search
6. Suggests useful filters or refinements based on AI insights
7. Matches the conversation stage (initial/refining/detailed)

Return ONLY a JSON object with this structure:
{
  "message": "Your friendly conversational response here. Be natural and helpful.",
  "followUpQuestions": [
    "Relevant question 1?",
    "Relevant question 2?",
    "Relevant question 3?"
  ],
  "suggestedFilters": {
    "skills": ["skill1", "skill2"],
    "experience": "3-5 years",
    "location": "specific location"
  },
  "conversationStage": "initial|refining|detailed|concluded",
  "confidence": 0.85
}

Guidelines:
- Use emojis sparingly and naturally
- Be specific about candidate strengths
- Ask questions that help narrow down the search
- Suggest actionable next steps
- Keep the tone professional but friendly
- If no candidates found, be encouraging and suggest alternatives
`;
  }

  private parseAIResponse(responseText: string): any {
    try {
      let cleanedText = responseText.trim();
      cleanedText = cleanedText.replace(/```json\s*/, '').replace(/```\s*$/, '');

      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleanedText = jsonMatch[0];
      }

      return JSON.parse(cleanedText);
    } catch (error) {
      throw new Error(`Failed to parse AI response: ${error.message}`);
    }
  }

  private enhanceResponse(
    aiResponse: any,
    queryAnalysis: QueryAnalysis,
    candidates: CandidateResult[],
    context?: ConversationContext,
    evaluationBatch?: any
  ): AIResponse {
    return {
      message: aiResponse.message || this.generateFallbackMessage(queryAnalysis, candidates),
      candidates: candidates.slice(0, 10), // Limit to top 10 candidates
      followUpQuestions: Array.isArray(aiResponse.followUpQuestions)
        ? aiResponse.followUpQuestions.slice(0, 3)
        : this.generateFallbackQuestions(queryAnalysis, candidates),
      suggestedFilters: aiResponse.suggestedFilters || this.generateSuggestedFilters(queryAnalysis),
      conversationStage: this.determineConversationStage(context, candidates.length),
      confidence: Math.max(0.1, Math.min(1.0, aiResponse.confidence || 0.7)),
      metadata: {
        totalCandidatesFound: candidates.length,
        searchFilters: this.extractSearchFilters(queryAnalysis),
        processingTime: 0, // Will be set by the calling service
      },
    };
  }

  private fallbackResponse(
    queryAnalysis: QueryAnalysis,
    candidates: CandidateResult[],
    context?: ConversationContext
  ): AIResponse {
    return {
      message: this.generateFallbackMessage(queryAnalysis, candidates),
      candidates: candidates.slice(0, 10),
      followUpQuestions: this.generateFallbackQuestions(queryAnalysis, candidates),
      suggestedFilters: this.generateSuggestedFilters(queryAnalysis),
      conversationStage: this.determineConversationStage(context, candidates.length),
      confidence: 0.6,
      metadata: {
        totalCandidatesFound: candidates.length,
        searchFilters: this.extractSearchFilters(queryAnalysis),
        processingTime: 0,
      },
    };
  }

  private generateFallbackMessage(queryAnalysis: QueryAnalysis, candidates: CandidateResult[]): string {
    if (candidates.length === 0) {
      return `I couldn't find any candidates matching "${queryAnalysis.jobTitle || 'your search'}" ${queryAnalysis.location?.state ? `in ${queryAnalysis.location.state}` : ''}. Would you like me to expand the search criteria or try different keywords?`;
    }

    if (candidates.length === 1) {
      const candidate = candidates[0];
      return `Great! I found 1 ${queryAnalysis.jobTitle || 'candidate'} ${queryAnalysis.location?.state ? `in ${queryAnalysis.location.state}` : ''}: **${candidate.name}** with ${candidate.yearsExperience} years of experience in ${candidate.primarySkills.slice(0, 3).join(', ')}. Would you like to see more details or search for additional candidates?`;
    }

    const topCandidate = candidates[0];
    return `Excellent! I found ${candidates.length} ${queryAnalysis.jobTitle || 'candidates'} ${queryAnalysis.location?.state ? `in ${queryAnalysis.location.state}` : ''}. The top match is **${topCandidate.name}** with ${topCandidate.yearsExperience} years of experience in ${topCandidate.primarySkills.slice(0, 2).join(' and ')}. Would you like to see more details about the top candidates or refine your search further?`;
  }

  private generateFallbackQuestions(queryAnalysis: QueryAnalysis, candidates: CandidateResult[]): string[] {
    const questions: string[] = [];

    if (candidates.length === 0) {
      questions.push("Would you like me to search in other locations?");
      questions.push("Should I look for related job titles or skills?");
      questions.push("What's the minimum experience level you'd accept?");
    } else if (candidates.length > 10) {
      questions.push("Would you like to filter by specific skills or experience level?");
      questions.push("Are you looking for remote, hybrid, or on-site candidates?");
      questions.push("What's your preferred experience range?");
    } else {
      questions.push("Would you like to see detailed profiles of the top candidates?");
      questions.push("Should I search for candidates with additional skills?");
      questions.push("Are there any specific requirements I should consider?");
    }

    return questions.slice(0, 3);
  }

  private generateSuggestedFilters(queryAnalysis: QueryAnalysis): any {
    const filters: any = {};

    if (queryAnalysis.skills && queryAnalysis.skills.length > 0) {
      filters.skills = queryAnalysis.skills;
    }

    if (queryAnalysis.location?.state) {
      filters.location = queryAnalysis.location.state;
    }

    if (queryAnalysis.experience?.level) {
      filters.experienceLevel = queryAnalysis.experience.level;
    }

    return filters;
  }

  private determineConversationStage(
    context?: ConversationContext,
    candidatesFound?: number
  ): 'initial' | 'refining' | 'detailed' | 'concluded' {
    if (!context) return 'initial';

    if (context.messageCount <= 2) return 'initial';
    if (context.messageCount <= 6 && candidatesFound && candidatesFound > 0) return 'refining';
    if (context.messageCount <= 10) return 'detailed';
    return 'concluded';
  }

  private extractSearchFilters(queryAnalysis: QueryAnalysis): any {
    return {
      jobTitle: queryAnalysis.jobTitle,
      skills: queryAnalysis.skills,
      location: queryAnalysis.location,
      experience: queryAnalysis.experience,
      workMode: queryAnalysis.workMode,
    };
  }

  // Method to generate clarification questions when query is unclear
  generateClarificationQuestions(queryAnalysis: QueryAnalysis): string[] {
    const questions: string[] = [];

    if (!queryAnalysis.jobTitle && queryAnalysis.confidence < 0.7) {
      questions.push("What specific role or job title are you looking for?");
    }

    if (!queryAnalysis.location?.state) {
      questions.push("Which location or state should I focus on?");
    }

    if (!queryAnalysis.skills || queryAnalysis.skills.length === 0) {
      questions.push("What key skills or technologies should the candidate have?");
    }

    if (!queryAnalysis.experience?.level && !queryAnalysis.experience?.minYears) {
      questions.push("What experience level are you targeting (junior, mid-level, senior)?");
    }

    return questions.slice(0, 2);
  }

  // Method to generate proactive suggestions
  generateProactiveSuggestions(candidates: CandidateResult[]): string[] {
    const suggestions: string[] = [];

    if (candidates.length > 20) {
      suggestions.push("Consider adding more specific skill requirements to narrow down the results");
    }

    if (candidates.length < 5) {
      suggestions.push("Try expanding the search to nearby locations or related skills");
    }

    const skillCounts = new Map<string, number>();
    candidates.forEach(c => {
      c.primarySkills.forEach(skill => {
        skillCounts.set(skill, (skillCounts.get(skill) || 0) + 1);
      });
    });

    const popularSkills = Array.from(skillCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([skill]) => skill);

    if (popularSkills.length > 0) {
      suggestions.push(`Most candidates have experience with: ${popularSkills.join(', ')}`);
    }

    return suggestions;
  }
}