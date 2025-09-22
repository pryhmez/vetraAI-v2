export interface LLMProvider {
  generateContent(prompt: string): Promise<string>;
  getName(): string;
}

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
  skills: string[];
  softSkills: string[];
  experienceSummary: string;
  education: Array<{
    institution: string;
    degree: string;
    year?: string;
    gpa?: string;
  }>;
  certifications: string[];
  yearsExperience: number;
  workExperience: Array<{
    company: string;
    position: string;
    startDate?: string;
    endDate?: string;
    duration?: string;
    responsibilities: string[];
    achievements: string[];
    technologies: string[];
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    url?: string;
    duration?: string;
  }>;
  achievements: string[];
  leadershipExperience: string[];
  confidenceScore: number;
}