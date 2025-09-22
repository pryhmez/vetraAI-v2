import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CVProcessingService } from '../cv-processing/cv-processing.service';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CVAnalysis } from '../cv-analysis/entities/cv-analysis.entity';

async function testSpecificCandidate() {
  console.log('🧪 Testing optimized CV processing for specific candidate...');

  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const cvProcessingService = app.get(CVProcessingService);
    const candidateRepository = app.get<Repository<Candidate>>(getRepositoryToken(Candidate));
    const cvAnalysisRepository = app.get<Repository<CVAnalysis>>(getRepositoryToken(CVAnalysis));

    const targetCandidateId = 'c62a834e-50be-4b46-826d-c3c9601b0f79';

    // Find the specific candidate
    const candidate = await candidateRepository.findOne({
      where: { id: targetCandidateId },
      relations: ['cvAnalysis']
    });

    if (!candidate) {
      console.log(`❌ Candidate with ID ${targetCandidateId} not found`);
      return;
    }

    console.log(`🎯 Testing optimized CV processing for: ${candidate.firstname} ${candidate.lastname}`);
    console.log(`📁 CV S3 Key: ${candidate.cvS3Key}`);

    if (!candidate.cvS3Key) {
      console.log('❌ Candidate has no CV S3 key');
      return;
    }

    // Delete existing CV analysis if it exists
    if (candidate.cvAnalysis) {
      console.log('🗑️ Removing existing CV analysis...');
      await cvAnalysisRepository.delete(candidate.cvAnalysis.id);
    }

    console.log('🚀 Starting optimized CV processing (1 AI call instead of 15+)...');
    const startTime = Date.now();

    const result = await cvProcessingService.processCV({
      candidateId: candidate.id,
      cvS3Key: candidate.cvS3Key,
      processAsync: false,
    });

    const processingTime = Date.now() - startTime;

    if (result.status === 'completed') {
      console.log('✅ Optimized CV processing successful!');
      console.log(`⏱️ Total processing time: ${processingTime}ms`);
      console.log(`📝 Extracted ${result.extractedText?.length} characters`);
      console.log(`🤖 AI Analysis: ${result.aiAnalysis?.personalInfo.name}`);
      console.log(`💡 AI Summary: ${result.aiAnalysis?.experienceSummary?.substring(0, 200)}...`);
      console.log(`🎯 Technical Skills: ${result.aiAnalysis?.skills.join(', ')}`);
      console.log(`🛠️ Tools: ${result.aiAnalysis?.softSkills.join(', ')}`);
      console.log(`📚 Frameworks: `);
      console.log(`💼 Experience: ${result.aiAnalysis?.yearsExperience} years`);
      console.log(`⭐ Key Strengths: ${result.aiAnalysis?.achievements?.join(', ')}`);
      console.log(`🏆 Career Highlights: ${result.aiAnalysis?.leadershipExperience?.join(', ')}`);

      // Show the efficiency gain
      console.log('\n📊 EFFICIENCY COMPARISON:');
      console.log('❌ Old approach: 1 CV analysis + 1 summary + 15 skill standardizations = 17 AI calls');
      console.log('✅ New approach: 1 comprehensive analysis = 1 AI call');
      console.log('🎉 Efficiency gain: 94% reduction in AI calls!');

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
  testSpecificCandidate()
    .then(() => {
      console.log('\n🏁 Test completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Test failed:', error);
      process.exit(1);
    });
}

export { testSpecificCandidate };