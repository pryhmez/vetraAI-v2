import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';

export interface CVAnalysisResult {
  personalInfo: {
    name?: string;
    email?: string;
    phone?: string;
    location?: {
      country?: string;
      state?: string;
      city?: string;
    };
  };
  professionalSummary?: string;
  skills: {
    technical: string[];
    soft: string[];
    tools: string[];
    frameworks: string[];
    languages: string[];
  };
  experience: Array<{
    company: string;
    position: string;
    startDate?: string;
    endDate?: string;
    duration?: string;
    responsibilities: string[];
    achievements: string[];
    technologies: string[];
  }>;
  education: Array<{
    institution: string;
    degree: string;
    field?: string;
    year?: string;
    gpa?: string;
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    url?: string;
    duration?: string;
  }>;
  certifications: Array<{
    name: string;
    issuer?: string;
    date?: string;
    expiryDate?: string;
  }>;
  yearsExperience: number;
  seniorityLevel: 'junior' | 'mid' | 'senior' | 'lead' | 'principal';
  confidenceScore: number;
}

@Injectable()
export class AIAnalysisService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required for AI analysis');
    }

    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-pro' });
  }

  async analyzeCVText(cvText: string, fileName?: string): Promise<CVAnalysisResult> {
    try {
      const prompt = this.buildAnalysisPrompt(cvText, fileName);
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const analysisText = response.text();

      // Parse the JSON response
      const analysis = this.parseAIResponse(analysisText);

      // Validate and enhance the analysis
      return this.validateAndEnhanceAnalysis(analysis, cvText);
    } catch (error) {
      throw new BadRequestException(`AI analysis failed: ${error.message}`);
    }
  }

  private buildAnalysisPrompt(cvText: string, fileName?: string): string {
    return `
You are an expert CV/Resume analyzer. Analyze the following CV text and extract structured information.

${fileName ? `File name: ${fileName}` : ''}

CV Text:
"""
${cvText}
"""

Extract and return ONLY a valid JSON object with the following structure (no additional text or markdown):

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
  "professionalSummary": "Brief professional summary if available",
  "skills": {
    "technical": ["list of technical skills like programming languages, databases"],
    "soft": ["list of soft skills like leadership, communication"],
    "tools": ["list of tools like Git, Docker, Photoshop"],
    "frameworks": ["list of frameworks like React, Django, Laravel"],
    "languages": ["list of spoken languages"]
  },
  "experience": [
    {
      "company": "Company name",
      "position": "Job title",
      "startDate": "YYYY-MM or YYYY if available",
      "endDate": "YYYY-MM or YYYY or 'Present' if current",
      "duration": "X years Y months or similar",
      "responsibilities": ["list of key responsibilities"],
      "achievements": ["list of achievements with metrics if available"],
      "technologies": ["technologies used in this role"]
    }
  ],
  "education": [
    {
      "institution": "University/School name",
      "degree": "Degree type (Bachelor's, Master's, etc.)",
      "field": "Field of study",
      "year": "Graduation year if available",
      "gpa": "GPA if mentioned"
    }
  ],
  "projects": [
    {
      "name": "Project name",
      "description": "Brief description",
      "technologies": ["technologies used"],
      "url": "project URL if available",
      "duration": "project duration if available"
    }
  ],
  "certifications": [
    {
      "name": "Certification name",
      "issuer": "Issuing organization",
      "date": "Date obtained if available",
      "expiryDate": "Expiry date if available"
    }
  ],
  "yearsExperience": 0,
  "seniorityLevel": "junior|mid|senior|lead|principal",
  "confidenceScore": 0.85
}

Rules:
1. Extract only information that is clearly present in the CV
2. Use null or empty arrays for missing information
3. Calculate yearsExperience based on work history
4. Determine seniorityLevel based on experience and responsibilities
5. Set confidenceScore (0.0-1.0) based on how clear and complete the information is
6. For dates, use consistent YYYY-MM format when possible
7. Be conservative with achievements - only include quantifiable results
8. Separate technical skills from tools and frameworks appropriately
9. Return valid JSON only, no markdown formatting
`;
  }

  private parseAIResponse(responseText: string): any {
    try {
      // Clean the response text
      let cleanedText = responseText.trim();

      // Remove markdown code blocks if present
      cleanedText = cleanedText.replace(/```json\s*/, '').replace(/```\s*$/, '');

      // Try to find JSON in the response
      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleanedText = jsonMatch[0];
      }

      return JSON.parse(cleanedText);
    } catch (error) {
      throw new BadRequestException(`Failed to parse AI response: ${error.message}`);
    }
  }

  private validateAndEnhanceAnalysis(analysis: any, originalText: string): CVAnalysisResult {
    // Ensure all required fields exist with defaults
    const validated: CVAnalysisResult = {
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
      professionalSummary: analysis.professionalSummary || null,
      skills: {
        technical: Array.isArray(analysis.skills?.technical) ? analysis.skills.technical : [],
        soft: Array.isArray(analysis.skills?.soft) ? analysis.skills.soft : [],
        tools: Array.isArray(analysis.skills?.tools) ? analysis.skills.tools : [],
        frameworks: Array.isArray(analysis.skills?.frameworks) ? analysis.skills.frameworks : [],
        languages: Array.isArray(analysis.skills?.languages) ? analysis.skills.languages : [],
      },
      experience: Array.isArray(analysis.experience) ? analysis.experience : [],
      education: Array.isArray(analysis.education) ? analysis.education : [],
      projects: Array.isArray(analysis.projects) ? analysis.projects : [],
      certifications: Array.isArray(analysis.certifications) ? analysis.certifications : [],
      yearsExperience: this.calculateYearsExperience(analysis.experience, analysis.yearsExperience),
      seniorityLevel: this.determineSeniorityLevel(analysis.seniorityLevel, analysis.yearsExperience, analysis.experience),
      confidenceScore: Math.max(0.1, Math.min(1.0, analysis.confidenceScore || 0.7)),
    };

    return validated;
  }

  private calculateYearsExperience(experience: any[], providedYears?: number): number {
    if (providedYears && typeof providedYears === 'number' && providedYears > 0) {
      return Math.min(50, providedYears); // Cap at 50 years
    }

    if (!Array.isArray(experience) || experience.length === 0) {
      return 0;
    }

    // Try to calculate from experience entries
    let totalMonths = 0;
    const currentYear = new Date().getFullYear();

    experience.forEach(exp => {
      if (exp.duration) {
        // Try to parse duration like "2 years 3 months"
        const yearMatch = exp.duration.match(/(\d+)\s*years?/i);
        const monthMatch = exp.duration.match(/(\d+)\s*months?/i);

        if (yearMatch) totalMonths += parseInt(yearMatch[1]) * 12;
        if (monthMatch) totalMonths += parseInt(monthMatch[1]);
      } else if (exp.startDate && exp.endDate) {
        // Try to calculate from dates
        const startYear = this.parseYear(exp.startDate);
        const endYear = exp.endDate.toLowerCase() === 'present' ? currentYear : this.parseYear(exp.endDate);

        if (startYear && endYear) {
          totalMonths += (endYear - startYear) * 12;
        }
      }
    });

    return Math.min(50, Math.round(totalMonths / 12));
  }

  private parseYear(dateString: string): number | null {
    if (!dateString) return null;

    const yearMatch = dateString.match(/(\d{4})/);
    return yearMatch ? parseInt(yearMatch[1]) : null;
  }

  private determineSeniorityLevel(
    providedLevel?: string,
    yearsExperience?: number,
    experience?: any[]
  ): 'junior' | 'mid' | 'senior' | 'lead' | 'principal' {
    // Use provided level if valid
    const validLevels = ['junior', 'mid', 'senior', 'lead', 'principal'];
    if (providedLevel && validLevels.includes(providedLevel)) {
      return providedLevel as any;
    }

    // Determine based on years of experience
    const years = yearsExperience || 0;

    if (years < 2) return 'junior';
    if (years < 5) return 'mid';
    if (years < 8) return 'senior';
    if (years < 12) return 'lead';
    return 'principal';
  }
}