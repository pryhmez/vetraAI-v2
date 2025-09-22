import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { CandidateService } from './candidate.service';
import { CandidateController } from './candidate.controller';
import { Candidate } from './entities/candidate.entity';
import { CandidateSkill } from './entities/candidate-skill.entity';
import { WorkExperience } from './entities/work-experience.entity';
import { Project } from './entities/project.entity';
import { MasterSkillsDictionary } from './entities/master-skills-dictionary.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Candidate,
      CandidateSkill,
      WorkExperience,
      Project,
      MasterSkillsDictionary,
    ]),
    BullModule.registerQueue({
      name: 'cv-processing',
    }),
  ],
  controllers: [CandidateController],
  providers: [CandidateService],
  exports: [CandidateService],
})
export class CandidateModule { }