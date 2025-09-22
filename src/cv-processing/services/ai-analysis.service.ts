import { Injectable, BadRequestException } from '@nestjs/common';
import { LLMService } from '../../llm/llm.service';
import { CVAnalysisResult } from '../../llm/interfaces/llm-provider.interface';

@Injectable()
export class AIAnalysisService {
  constructor(private llmService: LLMService) { }

  async analyzeCVText(cvText: string, fileName?: string): Promise<CVAnalysisResult> {
    try {
      console.log(`🤖 Starting comprehensive AI analysis using ${this.llmService.getCurrentProvider()} (all-in-one approach)`);

      return await this.llmService.analyzeCVComprehensive(cvText, fileName);
    } catch (error) {
      throw new BadRequestException(`AI analysis failed: ${error.message}`);
    }
  }
}