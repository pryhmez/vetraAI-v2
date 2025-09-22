import { Processor, Process } from '@nestjs/bull';
import type { Job } from 'bull';
import { Injectable, Logger } from '@nestjs/common';
import { CVProcessingService } from '../cv-processing.service';

export interface CVProcessingJob {
  cvAnalysisId?: number; // Optional - will be created if not provided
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
    const { cvAnalysisId, candidateId, cvS3Key } = job.data;

    this.logger.log(`Starting CV processing for candidate ${candidateId}, analysis ${cvAnalysisId}`);

    try {
      // Update job progress
      await job.progress(10);

      let result;

      if (cvAnalysisId) {
        // Reprocess existing CV analysis
        result = await this.cvProcessingService.reprocessCV(cvAnalysisId);
      } else {
        // Process new CV (this will create the analysis)
        result = await this.cvProcessingService.processCV({
          candidateId,
          cvS3Key,
          processAsync: false, // Process synchronously in the queue
        });
      }

      await job.progress(100);

      this.logger.log(`CV processing completed for candidate ${candidateId}, analysis ${result.cvAnalysisId}`);

      return result;
    } catch (error) {
      this.logger.error(`CV processing failed for candidate ${candidateId}, analysis ${cvAnalysisId}:`, error);
      throw error;
    }
  }
}