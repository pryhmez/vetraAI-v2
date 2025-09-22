import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { QueryAnalysis } from './query-processing.service';

export interface CandidateProfile {
  id: string;
  name: string;
  yearsExperience: number;
  seniorityLevel: string;
  location: string;
  primarySkills: string[];
  aiGeneratedSummary?: string;
  keyStrengths?: string[];
  careerHighlights?: string[];
  workExperience?: any[];
  projects?: any[];
  education?: any[];
  availabilityStatus?: string;
  preferredWorkMode?: string;
  salaryExpectation?: {
    min?: number;
    max?: number;
    currency?: string;
  };
}

export interface CandidateEvaluation {
  candidateId: string;
  matchScore: number; // 0-100, AI-determined
  matchReason: string;
  strengths: string[];
  concerns: string[];
  fitAssessment: 'excellent' | 'good' | 'fair' | 'poor';
  recommendationRank: number;
  aiConfidence: number;
}

export interface EvaluationBatch {
  evaluations: CandidateEvaluation[];
  batchSummary: string;
  totalProcessed: number;
  averageMatchScore: number;
  topCandidatesCount: number;
}

@Injectable()
export class CandidateEvaluationService {
  private genAI: GoogleGenerativeAI;
  private model: any;
  private readonly BATCH_SIZE = 5; // Process 5 candidates at a time
  private readonly MAX_CANDIDATES_PER_REQUEST = 20; // Configurable limit

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    }
  }

  async evaluateCandidates(
    jobRequirements: QueryAnalysis,
    candidates: CandidateProfile[],
    maxCandidates: number = this.MAX_CANDIDATES_PER_REQUEST
  ): Promise<EvaluationBatch> {
    if (!this.model) {
      return this.fallbackEvaluation(candidates, maxCandidates);
    }

    try {
      // Limit candidates to process
      const candidatesToProcess = candidates.slice(0, maxCandidates);
      const allEvaluations: CandidateEvaluation[] = [];

      // Process candidates in batches
      for (let i = 0; i < candidatesToProcess.length; i += this.BATCH_SIZE) {
        const batch = candidatesToProcess.slice(i, i + this.BATCH_SIZE);
        const batchEvaluations = await this.evaluateBatch(jobRequirements, batch);
        allEvaluations.push(...batchEvaluations);
      }

      // Sort by match score (AI-determined ranking)
      allEvaluations.sort((a, b) => b.matchScore - a.matchScore);

      // Add recommendation ranks
      allEvaluations.forEach((evaluation, index) => {
        evaluation.recommendationRank = index + 1;
      });

      const averageScore = allEvaluations.reduce((sum, evaluation) => sum + evaluation.matchScore, 0) / allEvaluations.length;
      const topCandidates = allEvaluations.filter(evaluation => evaluation.matchScore >= 70).length;

      return {
        evaluations: allEvaluations,
        batchSummary: await this.generateBatchSummary(jobRequirements, allEvaluations),
        totalProcessed: allEvaluations.length,
        averageMatchScore: Math.round(averageScore),
        topCandidatesCount: topCandidates,
      };

    } catch (error) {
      console.error('AI candidate evaluation failed:', error);
      return this.fallbackEvaluation(candidates, maxCandidates);
    }
  }

  private async evaluateBatch(
    jobRequirements: QueryAnalysis,
    candidates: CandidateProfile[]
  ): Promise<CandidateEvaluation[]> {
    const prompt = this.buildEvaluationPrompt(jobRequirements, candidates);

    const result = await this.model.generateContent(prompt);
    const response = await result.response;
    const evaluationText = response.text();

    return this.parseEvaluationResponse(evaluationText, candidates);
  }

  private buildEvaluationPrompt(jobRequirements: QueryAnalysis, candidates: CandidateProfile[]): string {
    const jobContext = `
JOB REQUIREMENTS:
- Position: ${jobRequirements.jobTitle || 'Not specified'}
- Required Skills: ${jobRequirements.skills?.join(', ') || 'Not specified'}
- Experience Level: ${jobRequirements.experience?.level || 'Any'} (${jobRequirements.experience?.minYears || 0}-${jobRequirements.experience?.maxYears || 50} years)
- Location: ${jobRequirements.location?.city || ''} ${jobRequirements.location?.state || ''} ${jobRequirements.location?.country || 'Any'}
- Work Mode: ${jobRequirements.workMode || 'Any'}
- Urgency: ${jobRequirements.urgency || 'Medium'}
`;

    const candidatesContext = candidates.map((candidate, index) => `
CANDIDATE ${index + 1}:
ID: ${candidate.id}
Name: ${candidate.name}
Experience: ${candidate.yearsExperience} years (${candidate.seniorityLevel})
Location: ${candidate.location}
Skills: ${candidate.primarySkills.join(', ')}
AI Summary: ${candidate.aiGeneratedSummary || 'No summary available'}
Key Strengths: ${candidate.keyStrengths?.join(', ') || 'Not specified'}
Career Highlights: ${candidate.careerHighlights?.join(', ') || 'Not specified'}
Availability: ${candidate.availabilityStatus || 'Unknown'}
Work Mode Preference: ${candidate.preferredWorkMode || 'Not specified'}
`).join('\n');

    return `
You are an expert technical recruiter evaluating candidates for a specific job opening. Analyze each candidate against the job requirements and provide detailed evaluations.

${jobContext}

${candidatesContext}

For each candidate, evaluate their fit and return a JSON array with this exact structure:

[
  {
    "candidateId": "candidate-id-here",
    "matchScore": 85,
    "matchReason": "Strong React and Node.js experience with 5+ years in fintech. Led teams and delivered scalable applications.",
    "strengths": ["Expert in required technologies", "Leadership experience", "Industry experience"],
    "concerns": ["Location mismatch", "Salary expectations might be high"],
    "fitAssessment": "excellent",
    "aiConfidence": 0.9
  }
]

Evaluation Criteria:
1. Technical Skills Match (40%): How well do their skills align with requirements?
2. Experience Level (25%): Does their experience level fit the role?
3. Industry/Domain Fit (15%): Relevant industry experience?
4. Location/Work Mode (10%): Geographic and work style compatibility?
5. Career Trajectory (10%): Growth potential and career progression?

Match Score Scale:
- 90-100: Perfect fit, immediate hire candidate
- 80-89: Excellent fit, strong candidate
- 70-79: Good fit, worth interviewing
- 60-69: Fair fit, consider if limited options
- Below 60: Poor fit, not recommended

Fit Assessment Options: "excellent", "good", "fair", "poor"

Be honest about concerns but focus on potential. Consider cultural fit, growth potential, and unique strengths.

Return only the JSON array, no additional text or markdown formatting.
`;
  }

  private parseEvaluationResponse(responseText: string, candidates: CandidateProfile[]): CandidateEvaluation[] {
    try {
      let cleanedText = responseText.trim();
      cleanedText = cleanedText.replace(/```json\s*/, '').replace(/```\s*$/, '');

      const jsonMatch = cleanedText.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        cleanedText = jsonMatch[0];
      }

      const evaluations = JSON.parse(cleanedText);

      // Validate and ensure all candidates are evaluated
      const validEvaluations: CandidateEvaluation[] = [];

      candidates.forEach(candidate => {
        const evaluation = evaluations.find((evalItem: any) => evalItem.candidateId === candidate.id);

        if (evaluation) {
          validEvaluations.push({
            candidateId: candidate.id,
            matchScore: Math.max(0, Math.min(100, evaluation.matchScore || 50)),
            matchReason: evaluation.matchReason || 'AI evaluation completed',
            strengths: Array.isArray(evaluation.strengths) ? evaluation.strengths : [],
            concerns: Array.isArray(evaluation.concerns) ? evaluation.concerns : [],
            fitAssessment: ['excellent', 'good', 'fair', 'poor'].includes(evaluation.fitAssessment)
              ? evaluation.fitAssessment : 'fair',
            recommendationRank: 0, // Will be set later
            aiConfidence: Math.max(0.1, Math.min(1.0, evaluation.aiConfidence || 0.7)),
          });
        } else {
          // Fallback for missing evaluations
          validEvaluations.push(this.createFallbackEvaluation(candidate));
        }
      });

      return validEvaluations;
    } catch (error) {
      console.error('Failed to parse evaluation response:', error);
      return candidates.map(candidate => this.createFallbackEvaluation(candidate));
    }
  }

  private createFallbackEvaluation(candidate: CandidateProfile): CandidateEvaluation {
    // Simple fallback scoring
    let score = 50;
    if (candidate.yearsExperience >= 5) score += 15;
    if (candidate.primarySkills.length >= 3) score += 10;
    if (candidate.seniorityLevel === 'senior' || candidate.seniorityLevel === 'lead') score += 10;

    return {
      candidateId: candidate.id,
      matchScore: Math.min(100, score),
      matchReason: `${candidate.seniorityLevel} professional with ${candidate.yearsExperience} years experience`,
      strengths: candidate.keyStrengths?.slice(0, 3) || ['Experienced professional'],
      concerns: ['Limited evaluation data available'],
      fitAssessment: score >= 70 ? 'good' : 'fair',
      recommendationRank: 0,
      aiConfidence: 0.6,
    };
  }

  private async generateBatchSummary(
    jobRequirements: QueryAnalysis,
    evaluations: CandidateEvaluation[]
  ): Promise<string> {
    try {
      const topCandidates = evaluations.filter(evaluation => evaluation.matchScore >= 70).length;
      const averageScore = evaluations.reduce((sum, evaluation) => sum + evaluation.matchScore, 0) / evaluations.length;

      const summaryPrompt = `
Summarize this candidate evaluation batch in 2-3 sentences:

Job: ${jobRequirements.jobTitle || 'Position'}
Total Candidates Evaluated: ${evaluations.length}
Top Candidates (70+ score): ${topCandidates}
Average Match Score: ${Math.round(averageScore)}

Top 3 Candidates:
${evaluations.slice(0, 3).map((evaluation, index) =>
        `${index + 1}. Score: ${evaluation.matchScore} - ${evaluation.matchReason}`
      ).join('\n')}

Create a brief, professional summary for the hiring manager about the candidate pool quality and recommendations.
`;

      const result = await this.model.generateContent(summaryPrompt);
      const response = await result.response;
      return response.text().trim();
    } catch (error) {
      return `Evaluated ${evaluations.length} candidates with an average match score of ${Math.round(evaluations.reduce((sum, evaluation) => sum + evaluation.matchScore, 0) / evaluations.length)}. ${evaluations.filter(evaluation => evaluation.matchScore >= 70).length} candidates show strong potential for this role.`;
    }
  }

  private fallbackEvaluation(candidates: CandidateProfile[], maxCandidates: number): EvaluationBatch {
    const candidatesToProcess = candidates.slice(0, maxCandidates);
    const evaluations = candidatesToProcess.map((candidate, index) => ({
      ...this.createFallbackEvaluation(candidate),
      recommendationRank: index + 1,
    }));

    const averageScore = evaluations.reduce((sum, evaluation) => sum + evaluation.matchScore, 0) / evaluations.length;
    const topCandidates = evaluations.filter(evaluation => evaluation.matchScore >= 70).length;

    return {
      evaluations,
      batchSummary: `Evaluated ${evaluations.length} candidates using fallback scoring. ${topCandidates} candidates show potential for this role.`,
      totalProcessed: evaluations.length,
      averageMatchScore: Math.round(averageScore),
      topCandidatesCount: topCandidates,
    };
  }

  // Configuration methods
  getMaxCandidatesLimit(): number {
    return this.MAX_CANDIDATES_PER_REQUEST;
  }

  setMaxCandidatesLimit(limit: number): void {
    if (limit > 0 && limit <= 100) {
      (this as any).MAX_CANDIDATES_PER_REQUEST = limit;
    }
  }
}