import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  BadRequestException
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsNotEmpty } from 'class-validator';
import { AIAgentService, ChatResponse } from './ai-agent.service';
import { ChatSession } from './entities/chat-session.entity';

class ChatMessageDto {
  @ApiProperty({ description: 'The message to send to the AI agent', example: 'digital marketer in Enugu' })
  @IsString()
  @IsNotEmpty()
  message: string;

  @ApiPropertyOptional({ description: 'Existing session ID to continue conversation' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'User ID for session tracking (can be any string)' })
  @IsOptional()
  @IsString()
  userId?: string;
}

class FollowUpDto {
  @ApiProperty({ description: 'Follow-up response message' })
  @IsString()
  @IsNotEmpty()
  response: string;
}

@ApiTags('ai-agent')
@Controller('ai-agent')
export class AIAgentController {
  constructor(private readonly aiAgentService: AIAgentService) { }

  @Post('chat')
  @ApiOperation({ summary: 'Send a message to the AI agent' })
  @ApiResponse({
    status: 200,
    description: 'AI agent response with candidate recommendations',
    schema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
        message: { type: 'string' },
        candidates: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              yearsExperience: { type: 'number' },
              primarySkills: { type: 'array', items: { type: 'string' } },
              location: { type: 'string' },
              matchScore: { type: 'number' },
            }
          }
        },
        followUpQuestions: { type: 'array', items: { type: 'string' } },
        conversationStage: { type: 'string' },
      }
    }
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request'
  })
  async chat(@Body() chatRequest: ChatMessageDto): Promise<ChatResponse> {
    if (!chatRequest.message || chatRequest.message.trim().length === 0) {
      throw new BadRequestException('Message cannot be empty');
    }

    return await this.aiAgentService.processChat({
      message: chatRequest.message.trim(),
      sessionId: chatRequest.sessionId,
      userId: chatRequest.userId,
    });
  }

  @Post('chat/:sessionId/follow-up')
  @ApiOperation({ summary: 'Send a follow-up response in an existing conversation (use "response" field)' })
  @ApiParam({ name: 'sessionId', description: 'Chat session ID' })
  @ApiResponse({
    status: 200,
    description: 'AI agent follow-up response'
  })
  @ApiResponse({
    status: 404,
    description: 'Chat session not found'
  })
  async followUp(
    @Param('sessionId') sessionId: string,
    @Body() followUpDto: FollowUpDto
  ): Promise<ChatResponse> {
    if (!followUpDto.response || followUpDto.response.trim().length === 0) {
      throw new BadRequestException('Follow-up response cannot be empty');
    }

    // Use the main chat processing with sessionId
    return await this.aiAgentService.processChat({
      message: followUpDto.response.trim(),
      sessionId: sessionId,
    });
  }

  @Post('chat/:sessionId/message')
  @ApiOperation({ summary: 'Send a follow-up message in an existing conversation (use "message" field)' })
  @ApiParam({ name: 'sessionId', description: 'Chat session ID' })
  @ApiResponse({
    status: 200,
    description: 'AI agent follow-up response'
  })
  @ApiResponse({
    status: 404,
    description: 'Chat session not found'
  })
  async followUpMessage(
    @Param('sessionId') sessionId: string,
    @Body() messageDto: { message: string }
  ): Promise<ChatResponse> {
    if (!messageDto.message || messageDto.message.trim().length === 0) {
      throw new BadRequestException('Message cannot be empty');
    }

    // Use the main chat processing with sessionId
    return await this.aiAgentService.processChat({
      message: messageDto.message.trim(),
      sessionId: sessionId,
    });
  }

  @Get('chat/:sessionId/history')
  @ApiOperation({ summary: 'Get chat history for a session' })
  @ApiParam({ name: 'sessionId', description: 'Chat session ID' })
  @ApiResponse({
    status: 200,
    description: 'Chat history',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['user', 'assistant'] },
          content: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          candidateResults: { type: 'array', items: { type: 'string' } },
        }
      }
    }
  })
  async getChatHistory(@Param('sessionId') sessionId: string): Promise<any> {
    return await this.aiAgentService.getChatHistory(sessionId);
  }

  @Post('chat/:sessionId/end')
  @ApiOperation({ summary: 'End a chat session' })
  @ApiParam({ name: 'sessionId', description: 'Chat session ID' })
  @ApiResponse({
    status: 200,
    description: 'Chat session ended successfully'
  })
  async endChatSession(@Param('sessionId') sessionId: string): Promise<{ message: string }> {
    await this.aiAgentService.endChatSession(sessionId);
    return { message: 'Chat session ended successfully' };
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Get user chat sessions' })
  @ApiQuery({ name: 'userId', description: 'User ID', required: false })
  @ApiResponse({
    status: 200,
    description: 'List of user chat sessions',
    type: [ChatSession]
  })
  async getUserSessions(@Query('userId') userId?: string): Promise<ChatSession[]> {
    if (!userId) {
      throw new BadRequestException('User ID is required');
    }

    return await this.aiAgentService.getUserSessions(userId);
  }

  @Get('skills/suggestions')
  @ApiOperation({ summary: 'Get skill suggestions for a query' })
  @ApiQuery({ name: 'q', description: 'Query string for skill suggestions' })
  @ApiResponse({
    status: 200,
    description: 'List of skill suggestions',
    schema: {
      type: 'object',
      properties: {
        suggestions: { type: 'array', items: { type: 'string' } }
      }
    }
  })
  async getSkillSuggestions(@Query('q') query: string): Promise<{ suggestions: string[] }> {
    if (!query || query.trim().length === 0) {
      throw new BadRequestException('Query parameter is required');
    }

    const suggestions = await this.aiAgentService.getSkillSuggestions(query.trim());
    return { suggestions };
  }

  @Post('demo')
  @ApiOperation({ summary: 'Demo endpoint for testing AI agent responses' })
  @ApiResponse({
    status: 200,
    description: 'Demo AI agent response'
  })
  async demo(@Body() request: { query: string }): Promise<ChatResponse> {
    if (!request.query) {
      throw new BadRequestException('Query is required');
    }

    // Process as a new chat session for demo purposes
    return await this.aiAgentService.processChat({
      message: request.query,
      userId: 'demo-user',
    });
  }

  @Get('health')
  @ApiOperation({ summary: 'Health check for AI agent service' })
  @ApiResponse({
    status: 200,
    description: 'AI agent service health status'
  })
  async healthCheck(): Promise<{ status: string; timestamp: string }> {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('config/evaluation-limits')
  @ApiOperation({ summary: 'Get current candidate evaluation limits' })
  @ApiResponse({
    status: 200,
    description: 'Current evaluation configuration'
  })
  async getEvaluationLimits(): Promise<{ maxCandidates: number }> {
    return await this.aiAgentService.getEvaluationLimits();
  }

  @Post('config/evaluation-limits')
  @ApiOperation({ summary: 'Update candidate evaluation limits' })
  @ApiResponse({
    status: 200,
    description: 'Evaluation limits updated successfully'
  })
  async updateEvaluationLimits(@Body() config: { maxCandidates: number }): Promise<{ message: string; maxCandidates: number }> {
    return await this.aiAgentService.updateEvaluationLimits(config.maxCandidates);
  }
}