import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Candidate } from '../candidate/entities/candidate.entity';
import { CVAnalysis, ProcessingStatus } from '../cv-analysis/entities/cv-analysis.entity';

async function checkCVStatus() {
  console.log('🔍 Checking CV analysis status...');

  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const candidateRepository = app.get<Repository<Candidate>>(getRepositoryToken(Candidate));
    const cvAnalysisRepository = app.get<Repository<CVAnalysis>>(getRepositoryToken(CVAnalysis));

    // Get overall statistics
    const totalCandidates = await candidateRepository.count();
    const candidatesWithCVs = await candidateRepository.count({
      where: { cvS3Key: 'NOT NULL' }
    });

    const totalAnalyses = await cvAnalysisRepository.count();
    const completedAnalyses = await cvAnalysisRepository.count({
      where: { processingStatus: ProcessingStatus.COMPLETED }
    });
    const failedAnalyses = await cvAnalysisRepository.count({
      where: { processingStatus: ProcessingStatus.FAILED }
    });
    const pendingAnalyses = await cvAnalysisRepository.count({
      where: { processingStatus: ProcessingStatus.PENDING }
    });

    // Check for analyses with AI summaries
    const analysesWithSummary = await cvAnalysisRepository.count({
      where: { aiGeneratedSummary: 'NOT NULL' }
    });

    console.log('\n📊 CV Analysis Status Report:');
    console.log('================================');
    console.log(`👥 Total Candidates: ${totalCandidates}`);
    console.log(`📄 Candidates with CVs: ${candidatesWithCVs}`);
    console.log(`🔬 Total CV Analyses: ${totalAnalyses}`);
    console.log(`✅ Completed Analyses: ${completedAnalyses}`);
    console.log(`❌ Failed Analyses: ${failedAnalyses}`);
    console.log(`⏳ Pending Analyses: ${pendingAnalyses}`);
    console.log(`🤖 Analyses with AI Summary: ${analysesWithSummary}`);

    // Find candidates with CVs but no analysis
    const candidatesNeedingAnalysis = await candidateRepository
      .createQueryBuilder('candidate')
      .leftJoin('candidate.cvAnalysis', 'cvAnalysis')
      .where('candidate.cvS3Key IS NOT NULL')
      .andWhere('candidate.cvS3Key != \'\'')
      .andWhere('cvAnalysis.id IS NULL')
      .getCount();

    console.log(`🚨 Candidates with CVs but no analysis: ${candidatesNeedingAnalysis}`);

    // Find analyses missing AI summaries
    const analysesMissingSummary = await cvAnalysisRepository
      .createQueryBuilder('analysis')
      .where('analysis.processingStatus = :status', { status: ProcessingStatus.COMPLETED })
      .andWhere('analysis.aiGeneratedSummary IS NULL')
      .getCount();

    console.log(`🚨 Completed analyses missing AI summary: ${analysesMissingSummary}`);

    if (candidatesNeedingAnalysis > 0 || analysesMissingSummary > 0) {
      console.log('\n⚠️ Issues detected! Run the reanalysis script:');
      console.log('npm run reanalyze-cvs');
    } else {
      console.log('\n✅ All CVs appear to be properly analyzed!');
    }

    // Show some sample data
    console.log('\n📋 Sample CV Analyses:');
    const sampleAnalyses = await cvAnalysisRepository
      .createQueryBuilder('analysis')
      .leftJoinAndSelect('analysis.candidate', 'candidate')
      .where('analysis.aiGeneratedSummary IS NOT NULL')
      .limit(3)
      .getMany();

    sampleAnalyses.forEach((analysis, index) => {
      console.log(`\n${index + 1}. ${analysis.candidate?.firstname} ${analysis.candidate?.lastname}`);
      console.log(`   Status: ${analysis.processingStatus}`);
      console.log(`   AI Summary: ${analysis.aiGeneratedSummary?.substring(0, 100)}...`);
      console.log(`   Key Strengths: ${analysis.keyStrengths?.join(', ') || 'None'}`);
    });

  } catch (error) {
    console.error('💥 Error checking CV status:', error);
  } finally {
    await app.close();
  }
}

// Handle script execution
if (require.main === module) {
  checkCVStatus()
    .then(() => {
      console.log('\n🏁 Status check completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Status check failed:', error);
      process.exit(1);
    });
}

export { checkCVStatus };