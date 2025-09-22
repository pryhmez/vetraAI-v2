import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';

export interface QueryAnalysis {
  jobTitle?: string;
  skills?: string[];
  location?: {
    country?: string;
    state?: string;
    city?: string;
  };
  experience?: {
    minYears?: number;
    maxYears?: number;
    level?: 'junior' | 'mid' | 'senior' | 'lead' | 'principal';
  };
  workMode?: 'remote' | 'hybrid' | 'onsite' | 'any';
  salaryRange?: {
    min?: number;
    max?: number;
    currency?: string;
  };
  urgency?: 'low' | 'medium' | 'high';
  queryType?: 'job_search' | 'candidate_details' | 'clarification' | 'general';
  confidence: number;
  extractedEntities: string[];
  suggestedFilters?: any;
}

@Injectable()
export class QueryProcessingService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    }
  }

  async analyzeQuery(query: string, conversationContext?: any): Promise<QueryAnalysis> {
    try {
      if (!this.model) {
        return this.fallbackAnalysis(query);
      }

      const prompt = this.buildAnalysisPrompt(query, conversationContext);
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const analysisText = response.text();

      const analysis = this.parseAIResponse(analysisText);
      return this.validateAndEnhanceAnalysis(analysis, query);
    } catch (error) {
      console.error('Query analysis failed:', error);
      return this.fallbackAnalysis(query);
    }
  }

  private buildAnalysisPrompt(query: string, context?: any): string {
    const contextInfo = context ? `
Previous conversation context:
- Last query: ${context.lastQuery || 'None'}
- Current filters: ${JSON.stringify(context.searchFilters || {})}
- Conversation stage: ${context.conversationStage || 'initial'}
` : '';

    return `
You are an expert HR assistant analyzing job search queries. Analyze this query and extract structured information.

${contextInfo}

User Query: "${query}"

Extract and return ONLY a valid JSON object with this structure:

{
  "jobTitle": "extracted job title or role",
  "skills": ["list", "of", "technical", "skills"],
  "location": {
    "country": "country if mentioned",
    "state": "state/province if mentioned",
    "city": "city if mentioned"
  },
  "experience": {
    "minYears": 0,
    "maxYears": 50,
    "level": "junior|mid|senior|lead|principal"
  },
  "workMode": "remote|hybrid|onsite|any",
  "salaryRange": {
    "min": 0,
    "max": 0,
    "currency": "USD|NGN|EUR|GBP"
  },
  "urgency": "low|medium|high",
  "queryType": "job_search|candidate_details|clarification|general",
  "confidence": 0.85,
  "extractedEntities": ["entity1", "entity2"],
  "suggestedFilters": {
    "additional": "filters",
    "that": "might be helpful"
  }
}

Rules:
1. Set queryType based on intent:
   - "job_search": Looking for candidates (e.g., "find developers", "marketing people")
   - "candidate_details": Asking about specific candidates
   - "clarification": Asking for more details or refinement
   - "general": General questions about the system
2. For location, be smart about common abbreviations (Lagos = Lagos State, Nigeria)
3. Extract skills from job titles (e.g., "React developer" → skills: ["react", "javascript"])
4. Infer experience level from context (e.g., "senior" → level: "senior", minYears: 5)
5. Set confidence based on how clear the query is (0.0-1.0)
6. Include all entities mentioned in extractedEntities
7. Return valid JSON only, no markdown formatting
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

  private validateAndEnhanceAnalysis(analysis: any, originalQuery: string): QueryAnalysis {
    return {
      jobTitle: analysis.jobTitle || this.extractJobTitleFallback(originalQuery),
      skills: Array.isArray(analysis.skills) ? analysis.skills : [],
      location: {
        country: analysis.location?.country || this.inferCountryFromQuery(originalQuery),
        state: analysis.location?.state || this.inferStateFromQuery(originalQuery),
        city: analysis.location?.city || undefined,
      },
      experience: {
        minYears: this.validateNumber(analysis.experience?.minYears, 0, 0),
        maxYears: this.validateNumber(analysis.experience?.maxYears, 50, 50),
        level: this.validateExperienceLevel(analysis.experience?.level),
      },
      workMode: this.validateWorkMode(analysis.workMode),
      salaryRange: {
        min: this.validateNumber(analysis.salaryRange?.min, 0, 0),
        max: this.validateNumber(analysis.salaryRange?.max, 0, 0),
        currency: analysis.salaryRange?.currency || 'USD',
      },
      urgency: this.validateUrgency(analysis.urgency),
      queryType: this.validateQueryType(analysis.queryType, originalQuery),
      confidence: Math.max(0.1, Math.min(1.0, analysis.confidence || 0.7)),
      extractedEntities: Array.isArray(analysis.extractedEntities) ? analysis.extractedEntities : [],
      suggestedFilters: analysis.suggestedFilters || {},
    };
  }

  private fallbackAnalysis(query: string): QueryAnalysis {
    const lowerQuery = query.toLowerCase();

    return {
      jobTitle: this.extractJobTitleFallback(query),
      skills: this.extractSkillsFallback(query),
      location: {
        country: this.inferCountryFromQuery(query),
        state: this.inferStateFromQuery(query),
        city: undefined,
      },
      experience: {
        minYears: 0,
        maxYears: 50,
        level: this.inferExperienceLevelFallback(query),
      },
      workMode: 'any',
      salaryRange: { min: 0, max: 0, currency: 'USD' },
      urgency: 'medium',
      queryType: lowerQuery.includes('find') || lowerQuery.includes('looking for') ? 'job_search' : 'general',
      confidence: 0.6,
      extractedEntities: this.extractEntitiesFallback(query),
      suggestedFilters: {},
    };
  }

  private extractJobTitleFallback(query: string): string {
    const jobTitlePatterns = [
      /(?:find|looking for|need|want)\s+(?:a\s+)?([a-zA-Z\s]+?)(?:\s+in|\s+from|\s+with|$)/i,
      /([a-zA-Z\s]+?)\s+(?:developer|engineer|manager|specialist|analyst|designer)/i,
      /(developer|engineer|manager|specialist|analyst|designer|marketer)/i,
    ];

    for (const pattern of jobTitlePatterns) {
      const match = query.match(pattern);
      if (match) {
        return match[1]?.trim() || match[0]?.trim();
      }
    }

    return '';
  }

  private extractSkillsFallback(query: string): string[] {
    const commonSkills = [
      'react', 'javascript', 'python', 'java', 'nodejs', 'angular', 'vue',
      'marketing', 'seo', 'social media', 'content', 'digital marketing',
      'design', 'ui', 'ux', 'figma', 'photoshop'
    ];

    const lowerQuery = query.toLowerCase();
    return commonSkills.filter(skill => lowerQuery.includes(skill));
  }

  private inferCountryFromQuery(query: string): string {
    const lowerQuery = query.toLowerCase();

    // Nigerian states/cities indicate Nigeria
    const nigerianLocations = ['lagos', 'abuja', 'kano', 'enugu', 'port harcourt', 'ibadan', 'kaduna'];
    if (nigerianLocations.some(location => lowerQuery.includes(location))) {
      return 'Nigeria';
    }

    if (lowerQuery.includes('nigeria')) return 'Nigeria';
    if (lowerQuery.includes('ghana')) return 'Ghana';
    if (lowerQuery.includes('kenya')) return 'Kenya';

    return 'Nigeria'; // Default for African context
  }

  private inferStateFromQuery(query: string): string | undefined {
    const lowerQuery = query.toLowerCase();

    const stateMap: { [key: string]: string } = {
      'lagos': 'Lagos',
      'abuja': 'FCT',
      'enugu': 'Enugu',
      'kano': 'Kano',
      'port harcourt': 'Rivers',
      'ibadan': 'Oyo',
      'kaduna': 'Kaduna',
    };

    for (const [keyword, state] of Object.entries(stateMap)) {
      if (lowerQuery.includes(keyword)) {
        return state;
      }
    }

    return undefined;
  }

  private inferExperienceLevelFallback(query: string): 'junior' | 'mid' | 'senior' | 'lead' | 'principal' | undefined {
    const lowerQuery = query.toLowerCase();

    if (lowerQuery.includes('senior') || lowerQuery.includes('lead')) return 'senior';
    if (lowerQuery.includes('junior') || lowerQuery.includes('entry')) return 'junior';
    if (lowerQuery.includes('mid') || lowerQuery.includes('intermediate')) return 'mid';

    return undefined;
  }

  private extractEntitiesFallback(query: string): string[] {
    const entities: string[] = [];
    const words = query.toLowerCase().split(/\s+/);

    // Add potential job titles, locations, skills
    words.forEach(word => {
      if (word.length > 2 && !['the', 'and', 'for', 'with', 'in'].includes(word)) {
        entities.push(word);
      }
    });

    return entities.slice(0, 10); // Limit to 10 entities
  }

  private validateNumber(value: any, min: number, defaultValue: number): number {
    const num = parseInt(value);
    return isNaN(num) ? defaultValue : Math.max(min, num);
  }

  private validateExperienceLevel(level: any): 'junior' | 'mid' | 'senior' | 'lead' | 'principal' | undefined {
    const validLevels = ['junior', 'mid', 'senior', 'lead', 'principal'];
    return validLevels.includes(level) ? level : undefined;
  }

  private validateWorkMode(mode: any): 'remote' | 'hybrid' | 'onsite' | 'any' {
    const validModes = ['remote', 'hybrid', 'onsite', 'any'];
    return validModes.includes(mode) ? mode : 'any';
  }

  private validateUrgency(urgency: any): 'low' | 'medium' | 'high' {
    const validUrgencies = ['low', 'medium', 'high'];
    return validUrgencies.includes(urgency) ? urgency : 'medium';
  }

  private validateQueryType(type: any, query: string): 'job_search' | 'candidate_details' | 'clarification' | 'general' {
    const validTypes = ['job_search', 'candidate_details', 'clarification', 'general'];
    if (validTypes.includes(type)) return type;

    // Fallback logic
    const lowerQuery = query.toLowerCase();
    if (lowerQuery.includes('find') || lowerQuery.includes('looking for') || lowerQuery.includes('need')) {
      return 'job_search';
    }

    return 'general';
  }
}