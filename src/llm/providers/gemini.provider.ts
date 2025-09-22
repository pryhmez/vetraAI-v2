import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LLMProvider } from '../interfaces/llm-provider.interface';
import { GoogleGenerativeAI } from '@google/generative-ai';

@Injectable()
export class GeminiProvider implements LLMProvider {
  private readonly logger = new Logger(GeminiProvider.name);
  private readonly genAI: GoogleGenerativeAI;
  private readonly model: any;
  private readonly modelName = 'gemini-2.0-flash'; // Same model as your Python version

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      this.logger.warn('GEMINI_API_KEY not configured');
      return;
    }

    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: this.modelName });
  }

  async generateContent(prompt: string): Promise<string> {
    if (!this.model) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    try {
      this.logger.log(`Making request to Gemini with model: ${this.modelName}`);

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const content = response.text();

      this.logger.log(`Gemini response received, length: ${content.length}`);

      return content;
    } catch (error) {
      this.logger.error(`Gemini API error: ${error.message}`);
      throw new Error(`Gemini API failed: ${error.message}`);
    }
  }

  getName(): string {
    return 'gemini';
  }
}