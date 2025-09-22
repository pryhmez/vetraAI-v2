import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CVProcessingService } from '../cv-processing/cv-processing.service';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CVAnalysis, ProcessingStatus } from '../cv-analysis/entities/cv-analysis.entity';

async function reanalyzeCVs() {
  console.log('🚀 Starting CV reanalysis script...');

  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const cvProcessingService = app.get(CVProcessingService);
    const candidateRepository = app.get<Repository<Candidate>>(getRepositoryToken(Candidate));
    const cvAnalysisRepository = app.get<Repository<CVAnalysis>>(getRepositoryToken(CVAnalysis));

    // Find all candidates with CV URLs but missing or failed CV analysis
    console.log('🔍 Finding candidates with CVs that need reanalysis...');

    const candidatesWithCVs = await candidateRepository
      .createQueryBuilder('candidate')
      .leftJoinAndSelect('candidate.cvAnalysis', 'cvAnalysis')
      .where('candidate.cvS3Key IS NOT NULL')
      .andWhere('candidate.cvS3Key != \'\'')
      .andWhere(
        '(cvAnalysis.id IS NULL OR cvAnalysis.processingStatus = :failed OR cvAnalysis.aiGeneratedSummary IS NULL)',
        { failed: ProcessingStatus.FAILED }
      )
      .getMany();

    console.log(`📊 Found ${candidatesWithCVs.length} candidates that need CV reanalysis`);

    if (candidatesWithCVs.length === 0) {
      console.log('✅ No CVs need reanalysis. All done!');
      return;
    }

    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < candidatesWithCVs.length; i++) {
      const candidate = candidatesWithCVs[i];
      console.log(`\n📋 Processing ${i + 1}/${candidatesWithCVs.length}: ${candidate.firstname} ${candidate.lastname}`);
      console.log(`📁 CV S3 Key: ${candidate.cvS3Key}`);

      try {
        // Delete existing failed analysis if it exists
        if (candidate.cvAnalysis) {
          console.log(`🗑️ Removing existing failed analysis...`);
          await cvAnalysisRepository.delete(candidate.cvAnalysis.id);
        }

        // Process the CV (only if cvS3Key exists)
        if (!candidate.cvS3Key) {
          console.log(`⚠️ Skipping ${candidate.firstname} ${candidate.lastname} - no CV S3 key`);
          continue;
        }

        const result = await cvProcessingService.processCV({
          candidateId: candidate.id,
          cvS3Key: candidate.cvS3Key,
          processAsync: false, // Process synchronously for the script
        });

        if (result.status === ProcessingStatus.COMPLETED) {
          successCount++;
          console.log(`✅ Successfully processed CV for ${candidate.firstname} ${candidate.lastname}`);

          // Log some key details
          if (result.aiAnalysis) {
            console.log(`   📝 AI Summary: ${result.aiAnalysis.experienceSummary?.substring(0, 100)}...`);
            console.log(`   🎯 Skills found: ${result.aiAnalysis.skills.length} technical, ${result.aiAnalysis.softSkills.length} soft`);
            console.log(`   💼 Experience: ${result.aiAnalysis.yearsExperience} years`);
          }
        } else {
          failureCount++;
          console.log(`❌ Failed to process CV for ${candidate.firstname} ${candidate.lastname}: ${result.error}`);
        }

      } catch (error) {
        failureCount++;
        console.error(`❌ Error processing CV for ${candidate.firstname} ${candidate.lastname}:`, error.message);
      }

      // Add a small delay to avoid overwhelming the AI service
      if (i < candidatesWithCVs.length - 1) {
        console.log('⏳ Waiting 2 seconds before next CV...');
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    console.log('\n🎉 CV Reanalysis Complete!');
    console.log(`✅ Successfully processed: ${successCount} CVs`);
    console.log(`❌ Failed to process: ${failureCount} CVs`);
    console.log(`📊 Total processed: ${successCount + failureCount} CVs`);

    if (failureCount > 0) {
      console.log('\n⚠️ Some CVs failed to process. Check the logs above for details.');
      console.log('You can run this script again to retry failed CVs.');
    }

  } catch (error) {
    console.error('💥 Script failed with error:', error);
  } finally {
    await app.close();
  }
}

// Handle script execution
if (require.main === module) {
  reanalyzeCVs()
    .then(() => {
      console.log('🏁 Script execution completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Script failed:', error);
      process.exit(1);
    });
}

export { reanalyzeCVs };