import { Processor, Process } from '@nestjs/bull';
import type { Job } from 'bull';
import { Injectable, Logger } from '@nestjs/common';
import { CVProcessingService } from '../cv-processing.service';

export interface CVProcessingJob {
  cvAnalysisId: number;
  candidateId: string;
  cvS3Key: string;
}

@Processor('cv-processing')
@Injectable()
export class CVProcessingProcessor {
  private readonly logger = new Logger(CVProcessingProcessor.name);

  constructor(private cvProcessingService: CVProcessingService) { }

  @Process('process-cv')
  async handleCVProcessing(job: Job<CVProcessingJob>) {
    const { cvAnalysisId, candidateId } = job.data;

    this.logger.log(`Starting CV processing for candidate ${candidateId}, analysis ${cvAnalysisId}`);

    try {
      // Update job progress
      await job.progress(10);

      // Reprocess the CV (this will handle the full pipeline)
      const result = await this.cvProcessingService.reprocessCV(cvAnalysisId);

      await job.progress(100);

      this.logger.log(`CV processing completed for candidate ${candidateId}, analysis ${cvAnalysisId}`);

      return result;
    } catch (error) {
      this.logger.error(`CV processing failed for candidate ${candidateId}, analysis ${cvAnalysisId}:`, error);
      throw error;
    }
  }
}