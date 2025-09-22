import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CandidateService } from '../candidate/candidate.service';

async function checkCandidateSkills() {
  console.log('🔍 Checking candidate skills in database...');

  const app = await NestFactory.createApplicationContext(AppModule);
  const candidateService = app.get(CandidateService);

  try {
    // Get all candidates
    const candidates = await candidateService.findAll();

    console.log(`📊 Found ${candidates.length} candidates in database`);

    for (const candidate of candidates) {
      console.log(`\n👤 ${candidate.firstname} ${candidate.lastname}:`);
      console.log(`   📧 Email: ${candidate.email}`);
      console.log(`   🎯 Primary Skills: ${candidate.primarySkills?.join(', ') || 'None'}`);
      console.log(`   💼 Years Experience: ${candidate.yearsExperience}`);
      console.log(`   📍 Location: ${candidate.city}, ${candidate.state}, ${candidate.country}`);

      if (candidate.cvAnalysis) {
        console.log(`   🤖 CV Analysis Skills: ${candidate.cvAnalysis.skills?.join(', ') || 'None'}`);
        console.log(`   🔍 Searchable Skills: ${candidate.cvAnalysis.searchableSkills?.join(', ') || 'None'}`);
      } else {
        console.log(`   ❌ No CV analysis found`);
      }

      if (candidate.candidateSkills && candidate.candidateSkills.length > 0) {
        const skillNames = candidate.candidateSkills.map(cs => cs.standardizedName);
        console.log(`   🏷️ Candidate Skills: ${skillNames.join(', ')}`);
      }
    }

  } catch (error) {
    console.error('❌ Error checking candidate skills:', error);
  } finally {
    await app.close();
  }
}

checkCandidateSkills();