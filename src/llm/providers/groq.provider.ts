import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LLMProvider } from '../interfaces/llm-provider.interface';
import axios from 'axios';

@Injectable()
export class GroqProvider implements LLMProvider {
  private readonly logger = new Logger(GroqProvider.name);
  private readonly apiKey: string;
  private readonly apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
  private readonly model = 'llama3-70b-8192'; // Same model as your Python version

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('GROQ_API_KEY') || '';
    if (!this.apiKey) {
      this.logger.warn('GROQ_API_KEY not configured');
    }
  }

  async generateContent(prompt: string): Promise<string> {
    if (!this.apiKey) {
      throw new Error('GROQ_API_KEY not configured');
    }

    try {
      this.logger.log(`Making request to Groq with model: ${this.model}`);

      const response = await axios.post(
        this.apiUrl,
        {
          model: this.model,
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.1,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 60000, // 60 seconds timeout
        }
      );

      const content = response.data.choices[0].message.content;
      this.logger.log(`Groq response received, length: ${content.length}`);

      return content;
    } catch (error) {
      this.logger.error(`Groq API error: ${error.message}`);
      throw new Error(`Groq API failed: ${error.message}`);
    }
  }

  getName(): string {
    return 'groq';
  }
}