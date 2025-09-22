import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CVProcessingService } from '../cv-processing/cv-processing.service';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CVAnalysis } from '../cv-analysis/entities/cv-analysis.entity';

async function testSingleCV() {
  console.log('🧪 Testing single CV processing...');

  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const cvProcessingService = app.get(CVProcessingService);
    const candidateRepository = app.get<Repository<Candidate>>(getRepositoryToken(Candidate));

    // Find one candidate with a CV
    const candidateWithCV = await candidateRepository
      .createQueryBuilder('candidate')
      .where('candidate.cvS3Key IS NOT NULL')
      .andWhere('candidate.cvS3Key != \'\'')
      .limit(1)
      .getOne();

    if (!candidateWithCV) {
      console.log('❌ No candidates with CVs found');
      return;
    }

    console.log(`🎯 Testing CV for: ${candidateWithCV.firstname} ${candidateWithCV.lastname}`);
    console.log(`📁 CV S3 Key: ${candidateWithCV.cvS3Key}`);

    if (!candidateWithCV.cvS3Key) {
      console.log('❌ Candidate has no CV S3 key');
      return;
    }

    // Delete existing CV analysis if it exists to avoid unique constraint violation
    const cvAnalysisRepository = app.get<Repository<CVAnalysis>>(getRepositoryToken(CVAnalysis));

    const existingAnalysis = await cvAnalysisRepository.findOne({
      where: { candidateId: candidateWithCV.id }
    });

    if (existingAnalysis) {
      console.log('🗑️ Removing existing CV analysis...');
      await cvAnalysisRepository.delete(existingAnalysis.id);
    }

    const result = await cvProcessingService.processCV({
      candidateId: candidateWithCV.id,
      cvS3Key: candidateWithCV.cvS3Key,
      processAsync: false,
    });

    if (result.status === 'completed') {
      console.log('✅ CV processing successful!');
      console.log(`📝 Extracted ${result.extractedText?.length} characters`);
      console.log(`🤖 AI Analysis: ${result.aiAnalysis?.personalInfo.name}`);
      console.log(`💡 AI Summary: ${result.aiAnalysis?.experienceSummary?.substring(0, 200)}...`);
    } else {
      console.log(`❌ CV processing failed: ${result.error}`);
    }

  } catch (error) {
    console.error('💥 Test failed:', error.message);
  } finally {
    await app.close();
  }
}

// Handle script execution
if (require.main === module) {
  testSingleCV()
    .then(() => {
      console.log('🏁 Test completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Test failed:', error);
      process.exit(1);
    });
}

export { testSingleCV };