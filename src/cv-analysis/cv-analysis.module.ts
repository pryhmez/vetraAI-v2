import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CVAnalysis } from './entities/cv-analysis.entity';

@Module({
  imports: [TypeOrmModule.forFeature([CVAnalysis])],
  providers: [],
  exports: [],
})
export class CvAnalysisModule { }