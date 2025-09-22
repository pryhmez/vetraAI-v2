import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LLMProvider, CVAnalysisResult } from './interfaces/llm-provider.interface';
import { GeminiProvider } from './providers/gemini.provider';
import { GroqProvider } from './providers/groq.provider';

@Injectable()
export class LLMService {
  private readonly logger = new Logger(LLMService.name);
  private readonly provider: LLMProvider;

  constructor(
    private configService: ConfigService,
    private geminiProvider: GeminiProvider,
    private groqProvider: GroqProvider,
  ) {
    const providerName = this.configService.get<string>('LLM_PROVIDER', 'groq');

    switch (providerName.toLowerCase()) {
      case 'gemini':
        this.provider = this.geminiProvider;
        break;
      case 'groq':
        this.provider = this.groqProvider;
        break;
      default:
        this.logger.warn(`Unknown LLM provider: ${providerName}, defaulting to Groq`);
        this.provider = this.groqProvider;
    }

    this.logger.log(`Using LLM provider: ${this.provider.getName()}`);
  }

  async analyzeCVComprehensive(cvText: string, fileName?: string): Promise<CVAnalysisResult> {
    const prompt = this.buildComprehensiveAnalysisPrompt(cvText, fileName);

    try {
      const response = await this.provider.generateContent(prompt);
      const analysis = this.parseJSONResponse(response);
      return this.validateAnalysis(analysis);
    } catch (error) {
      this.logger.error(`CV analysis failed: ${error.message}`);
      throw new Error(`CV analysis failed: ${error.message}`);
    }
  }

  private buildComprehensiveAnalysisPrompt(cvText: string, fileName?: string): string {
    return `
You are an expert CV analysis AI designed to extract structured information for candidate-job matching and ranking.

${fileName ? `File name: ${fileName}` : ''}

CV Text:
"""
${cvText}
"""

Extract and structure ALL information from this CV. Return ONLY a valid JSON object with this EXACT structure:

{
  "personalInfo": {
    "name": "Full name if found",
    "email": "email@example.com if found", 
    "phone": "phone number if found",
    "location": {
      "country": "country if found",
      "state": "state/province if found", 
      "city": "city if found"
    }
  },
  "skills": ["javascript", "python", "react", "docker"],
  "softSkills": ["communication", "leadership", "teamwork", "problem-solving"],
  "experienceSummary": "Concise 2-3 sentence summary of their professional experience and expertise",
  "education": [
    {
      "institution": "University/School name",
      "degree": "Degree type and field",
      "year": "Graduation year",
      "gpa": "GPA if mentioned"
    }
  ],
  "certifications": ["AWS Certified Solutions Architect", "PMP Certification"],
  "yearsExperience": 5,
  "workExperience": [
    {
      "company": "Company name (REQUIRED - never null)",
      "position": "Job title (REQUIRED - never null)", 
      "startDate": "YYYY-MM-DD format",
      "endDate": "YYYY-MM-DD format or 'Present' if current job",
      "duration": "2 years 3 months",
      "responsibilities": ["Key responsibility 1", "Key responsibility 2"],
      "achievements": ["Achievement with metrics", "Another achievement"],
      "technologies": ["javascript", "react", "nodejs"]
    }
  ],
  "projects": [
    {
      "name": "Project name",
      "description": "Brief project description",
      "technologies": ["react", "nodejs", "mongodb"],
      "url": "project URL if available",
      "duration": "3 months"
    }
  ],
  "achievements": ["Built system that increased efficiency by 40%", "Led team of 5 developers"],
  "leadershipExperience": ["Team Lead at Company X", "Mentored 3 junior developers"],
  "confidenceScore": 0.85
}

CRITICAL EXTRACTION RULES:
1. **Skills**: Extract ALL technical skills, standardize to lowercase (javascript not JS, postgresql not PostgreSQL)
2. **Soft Skills**: Extract communication, leadership, teamwork, problem-solving, etc.
3. **Years Experience**: Calculate total years from work history
4. **Work Experience**: Extract ALL jobs - NEVER leave company or position as null/empty
5. **Projects**: Extract personal/professional projects with technologies used
6. **Achievements**: Extract quantifiable accomplishments with metrics
7. **Leadership**: Extract any leadership roles or team management experience
8. **Education**: Extract degrees, institutions, graduation years
9. **Certifications**: Extract professional certifications

FIELD REQUIREMENTS (NEVER NULL/EMPTY):
- workExperience.company: ALWAYS provide company name, use "Self-Employed" or "Freelance" if unclear
- workExperience.position: ALWAYS provide job title, use "Content Creator" or "Developer" if unclear
- workExperience.startDate: Use YYYY-MM-DD format
- workExperience.endDate: Use YYYY-MM-DD format or "Present" for current jobs
- workExperience.responsibilities: Array of strings, never empty
- workExperience.achievements: Array of strings, can be empty if none found
- workExperience.technologies: Array of lowercase tech skills used in that role

STANDARDIZATION REQUIREMENTS:
- Use lowercase for technical skills: "javascript", "python", "react", "docker"
- Standardize database names: "postgresql", "mysql", "mongodb", "redis"  
- Standardize cloud platforms: "aws", "azure", "gcp"
- Standardize frameworks: "react", "angular", "vue", "django", "flask"
- Use standard soft skills: "communication", "leadership", "teamwork", "problem-solving"

QUALITY REQUIREMENTS:
- Extract ONLY information clearly present in the CV
- NEVER return null for required fields - always provide a reasonable default
- Set confidenceScore (0.0-1.0) based on information clarity and completeness
- Return valid JSON only, no markdown formatting
- Be thorough - don't miss any skills, experience, or achievements

Focus on completeness and accuracy for optimal candidate matching.
`;
  }

  private parseJSONResponse(response: string): any {
    try {
      // Try to extract JSON from markdown code blocks first
      const jsonMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[1]);
      }

      // Try to find JSON object in the content
      const objectMatch = response.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        return JSON.parse(objectMatch[0]);
      }

      // Try to parse the entire response as JSON
      return JSON.parse(response);
    } catch (error) {
      this.logger.error(`Failed to parse JSON response: ${error.message}`);
      this.logger.debug(`Raw response: ${response}`);
      throw new Error(`Failed to parse LLM response as JSON: ${error.message}`);
    }
  }

  private validateAnalysis(analysis: any): CVAnalysisResult {
    // Ensure all required fields exist with defaults
    return {
      personalInfo: {
        name: analysis.personalInfo?.name || null,
        email: analysis.personalInfo?.email || null,
        phone: analysis.personalInfo?.phone || null,
        location: {
          country: analysis.personalInfo?.location?.country || null,
          state: analysis.personalInfo?.location?.state || null,
          city: analysis.personalInfo?.location?.city || null,
        },
      },
      skills: Array.isArray(analysis.skills) ? analysis.skills : [],
      softSkills: Array.isArray(analysis.softSkills) ? analysis.softSkills : [],
      experienceSummary: analysis.experienceSummary || `Professional with ${analysis.yearsExperience || 0} years of experience`,
      education: Array.isArray(analysis.education) ? analysis.education : [],
      certifications: Array.isArray(analysis.certifications) ? analysis.certifications : [],
      yearsExperience: Math.max(0, Math.min(50, analysis.yearsExperience || 0)),
      workExperience: Array.isArray(analysis.workExperience) ? analysis.workExperience : [],
      projects: Array.isArray(analysis.projects) ? analysis.projects : [],
      achievements: Array.isArray(analysis.achievements) ? analysis.achievements : [],
      leadershipExperience: Array.isArray(analysis.leadershipExperience) ? analysis.leadershipExperience : [],
      confidenceScore: Math.max(0.1, Math.min(1.0, analysis.confidenceScore || 0.7)),
    };
  }



  getCurrentProvider(): string {
    return this.provider.getName();
  }
}