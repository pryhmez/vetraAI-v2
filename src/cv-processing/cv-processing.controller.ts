import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  BadRequestException,
  ParseIntPipe
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { CVProcessingService, CVProcessingResult } from './cv-processing.service';
import { CVAnalysis } from '../cv-analysis/entities/cv-analysis.entity';

class ProcessCVDto {
  candidateId: string;
  cvS3Key: string;
  processAsync?: boolean;
}

@ApiTags('cv-processing')
@Controller('cv-processing')
export class CVProcessingController {
  constructor(private readonly cvProcessingService: CVProcessingService) { }

  @Post('process')
  @ApiOperation({ summary: 'Process a CV from S3 key' })
  @ApiResponse({
    status: 201,
    description: 'CV processing started',
    schema: {
      type: 'object',
      properties: {
        cvAnalysisId: { type: 'number' },
        status: { type: 'string' },
        processingTime: { type: 'number' },
      }
    }
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request or processing error'
  })
  async processCV(@Body() processData: ProcessCVDto): Promise<CVProcessingResult> {
    if (!processData.candidateId) {
      throw new BadRequestException('Candidate ID is required');
    }

    if (!processData.cvS3Key) {
      throw new BadRequestException('CV S3 key is required');
    }

    return await this.cvProcessingService.processCV({
      candidateId: processData.candidateId,
      cvS3Key: processData.cvS3Key,
      processAsync: processData.processAsync || false,
    });
  }

  @Post('process-async')
  @ApiOperation({ summary: 'Process CV in background' })
  @ApiResponse({
    status: 201,
    description: 'CV queued for background processing',
    schema: {
      type: 'object',
      properties: {
        cvAnalysisId: { type: 'number' },
        status: { type: 'string', enum: ['pending'] },
      }
    }
  })
  async processCVAsync(@Body() processData: { candidateId: string; cvS3Key: string }): Promise<CVProcessingResult> {
    if (!processData.candidateId) {
      throw new BadRequestException('Candidate ID is required');
    }

    if (!processData.cvS3Key) {
      throw new BadRequestException('CV S3 key is required');
    }

    return await this.cvProcessingService.processCV({
      candidateId: processData.candidateId,
      cvS3Key: processData.cvS3Key,
      processAsync: true,
    });
  }

  @Get('status/:id')
  @ApiOperation({ summary: 'Get CV processing status' })
  @ApiParam({ name: 'id', description: 'CV Analysis ID' })
  @ApiResponse({
    status: 200,
    description: 'CV processing status',
    type: CVAnalysis
  })
  @ApiResponse({
    status: 404,
    description: 'CV analysis not found'
  })
  async getCVProcessingStatus(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CVAnalysis> {
    return await this.cvProcessingService.getCVAnalysisStatus(id);
  }

  @Post('reprocess/:id')
  @ApiOperation({ summary: 'Reprocess an existing CV' })
  @ApiParam({ name: 'id', description: 'CV Analysis ID' })
  @ApiResponse({
    status: 200,
    description: 'CV reprocessed successfully',
    schema: {
      type: 'object',
      properties: {
        cvAnalysisId: { type: 'number' },
        status: { type: 'string' },
        processingTime: { type: 'number' },
      }
    }
  })
  @ApiResponse({
    status: 404,
    description: 'CV analysis not found'
  })
  async reprocessCV(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CVProcessingResult> {
    return await this.cvProcessingService.reprocessCV(id);
  }

  @Get('candidate/:candidateId')
  @ApiOperation({ summary: 'Get CV analysis for a candidate' })
  @ApiParam({ name: 'candidateId', description: 'Candidate UUID' })
  @ApiResponse({
    status: 200,
    description: 'CV analysis data',
    type: CVAnalysis
  })
  async getCandidateCVAnalysis(
    @Param('candidateId') candidateId: string,
  ): Promise<CVAnalysis | null> {
    // Find CV analysis by candidate ID
    const candidate = await this.cvProcessingService['candidateRepository'].findOne({
      where: { id: candidateId },
      relations: ['cvAnalysis']
    });

    return candidate?.cvAnalysis || null;
  }
}