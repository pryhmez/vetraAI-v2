import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Candidate, SeniorityLevel, WorkMode, AvailabilityStatus } from './entities/candidate.entity';
import { CandidateSkill } from './entities/candidate-skill.entity';
import { WorkExperience } from './entities/work-experience.entity';
import { Project } from './entities/project.entity';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { CandidateResponseDto } from './dto/candidate-response.dto';

export interface CandidateSearchFilters {
  skills?: string[];
  location?: {
    country?: string;
    state?: string;
    city?: string;
  };
  experience?: {
    minYears?: number;
    maxYears?: number;
  };
  seniorityLevel?: SeniorityLevel[];
  workMode?: WorkMode[];
  availabilityStatus?: AvailabilityStatus[];
  salaryRange?: {
    min?: number;
    max?: number;
    currency?: string;
  };
}

@Injectable()
export class CandidateService {
  constructor(
    @InjectRepository(Candidate)
    private candidateRepository: Repository<Candidate>,
    @InjectRepository(CandidateSkill)
    private candidateSkillRepository: Repository<CandidateSkill>,
    @InjectRepository(WorkExperience)
    private workExperienceRepository: Repository<WorkExperience>,
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
  ) { }

  async create(createCandidateDto: CreateCandidateDto): Promise<CandidateResponseDto> {
    // Check if candidate with email already exists
    const existingCandidate = await this.candidateRepository.findOne({
      where: { email: createCandidateDto.email }
    });

    if (existingCandidate) {
      throw new ConflictException('A candidate with this email already exists');
    }

    // Validate salary expectations
    if (createCandidateDto.salaryExpectationMin && createCandidateDto.salaryExpectationMax) {
      if (createCandidateDto.salaryExpectationMin > createCandidateDto.salaryExpectationMax) {
        throw new BadRequestException('Minimum salary expectation cannot be greater than maximum');
      }
    }

    // Set default values and parse dates
    const candidateData: Partial<Candidate> = {
      ...createCandidateDto,
      availabilityStatus: createCandidateDto.availabilityStatus || AvailabilityStatus.AVAILABLE,
      salaryCurrency: createCandidateDto.salaryCurrency || 'USD',
      primarySkills: createCandidateDto.primarySkills || [],
      softSkills: createCandidateDto.softSkills || [],
      lastActive: new Date(),
      availableFrom: createCandidateDto.availableFrom ? new Date(createCandidateDto.availableFrom) : undefined,
    };

    // Create new candidate
    const candidate = this.candidateRepository.create(candidateData);
    const savedCandidate = await this.candidateRepository.save(candidate);

    return this.mapToResponseDto(savedCandidate);
  }

  async findAll(): Promise<CandidateResponseDto[]> {
    const candidates = await this.candidateRepository.find({
      relations: ['cvAnalysis', 'candidateSkills', 'workExperiences', 'projects'],
      order: { createdAt: 'DESC' }
    });

    return candidates.map(candidate => this.mapToResponseDto(candidate));
  }

  async findWithFilters(filters: CandidateSearchFilters): Promise<CandidateResponseDto[]> {
    const queryBuilder = this.buildFilteredQuery(filters);
    const candidates = await queryBuilder.getMany();
    return candidates.map(candidate => this.mapToResponseDto(candidate));
  }

  async searchBySkillsAndLocation(skills: string[], location: { country?: string; state?: string; city?: string }, limit: number = 50): Promise<CandidateResponseDto[]> {
    const queryBuilder = this.candidateRepository
      .createQueryBuilder('candidate')
      .leftJoinAndSelect('candidate.cvAnalysis', 'cvAnalysis')
      .leftJoinAndSelect('candidate.candidateSkills', 'candidateSkills')
      .leftJoinAndSelect('candidate.workExperiences', 'workExperiences')
      .leftJoinAndSelect('candidate.projects', 'projects');

    // Location filtering
    if (location.country) {
      queryBuilder.andWhere('candidate.country = :country', { country: location.country });
    }
    if (location.state) {
      queryBuilder.andWhere('candidate.state = :state', { state: location.state });
    }
    if (location.city) {
      queryBuilder.andWhere('candidate.city = :city', { city: location.city });
    }

    // Skills filtering - check both legacy fields and normalized skills
    if (skills && skills.length > 0) {
      queryBuilder.andWhere(
        '(candidate.primarySkills && :skills OR cvAnalysis.searchableSkills && :skills OR candidateSkills.standardizedName IN (:...skillNames))',
        { skills, skillNames: skills }
      );
    }

    queryBuilder
      .orderBy('candidate.yearsExperience', 'DESC')
      .addOrderBy('candidate.createdAt', 'DESC')
      .limit(limit);

    const candidates = await queryBuilder.getMany();
    return candidates.map(candidate => this.mapToResponseDto(candidate));
  }

  async findOne(id: string): Promise<CandidateResponseDto> {
    const candidate = await this.candidateRepository.findOne({
      where: { id },
      relations: ['cvAnalysis', 'candidateSkills', 'workExperiences', 'projects']
    });

    if (!candidate) {
      throw new NotFoundException(`Candidate with ID ${id} not found`);
    }

    return this.mapToResponseDto(candidate);
  }

  async findByEmail(email: string): Promise<CandidateResponseDto | null> {
    const candidate = await this.candidateRepository.findOne({
      where: { email },
      relations: ['cvAnalysis', 'candidateSkills', 'workExperiences', 'projects']
    });

    return candidate ? this.mapToResponseDto(candidate) : null;
  }

  async updateLastActive(candidateId: string): Promise<void> {
    await this.candidateRepository.update(candidateId, { lastActive: new Date() });
  }

  async updateAvailabilityStatus(candidateId: string, status: AvailabilityStatus): Promise<CandidateResponseDto> {
    const candidate = await this.findOne(candidateId);
    if (!candidate) {
      throw new NotFoundException(`Candidate with ID ${candidateId} not found`);
    }

    await this.candidateRepository.update(candidateId, { availabilityStatus: status });
    return this.findOne(candidateId);
  }

  private buildFilteredQuery(filters: CandidateSearchFilters): SelectQueryBuilder<Candidate> {
    const queryBuilder = this.candidateRepository
      .createQueryBuilder('candidate')
      .leftJoinAndSelect('candidate.cvAnalysis', 'cvAnalysis')
      .leftJoinAndSelect('candidate.candidateSkills', 'candidateSkills')
      .leftJoinAndSelect('candidate.workExperiences', 'workExperiences')
      .leftJoinAndSelect('candidate.projects', 'projects');

    // Location filters
    if (filters.location?.country) {
      queryBuilder.andWhere('candidate.country = :country', { country: filters.location.country });
    }
    if (filters.location?.state) {
      queryBuilder.andWhere('candidate.state = :state', { state: filters.location.state });
    }
    if (filters.location?.city) {
      queryBuilder.andWhere('candidate.city = :city', { city: filters.location.city });
    }

    // Experience filters
    if (filters.experience?.minYears !== undefined) {
      queryBuilder.andWhere('candidate.yearsExperience >= :minYears', { minYears: filters.experience.minYears });
    }
    if (filters.experience?.maxYears !== undefined) {
      queryBuilder.andWhere('candidate.yearsExperience <= :maxYears', { maxYears: filters.experience.maxYears });
    }

    // Seniority level filter
    if (filters.seniorityLevel && filters.seniorityLevel.length > 0) {
      queryBuilder.andWhere('candidate.seniorityLevel IN (:...seniorityLevels)', { seniorityLevels: filters.seniorityLevel });
    }

    // Work mode filter
    if (filters.workMode && filters.workMode.length > 0) {
      queryBuilder.andWhere('candidate.preferredWorkMode IN (:...workModes)', { workModes: filters.workMode });
    }

    // Availability status filter
    if (filters.availabilityStatus && filters.availabilityStatus.length > 0) {
      queryBuilder.andWhere('candidate.availabilityStatus IN (:...availabilityStatuses)', { availabilityStatuses: filters.availabilityStatus });
    }

    // Salary range filter
    if (filters.salaryRange?.min !== undefined) {
      queryBuilder.andWhere('(candidate.salaryExpectationMin >= :minSalary OR candidate.salaryExpectationMin IS NULL)', { minSalary: filters.salaryRange.min });
    }
    if (filters.salaryRange?.max !== undefined) {
      queryBuilder.andWhere('(candidate.salaryExpectationMax <= :maxSalary OR candidate.salaryExpectationMax IS NULL)', { maxSalary: filters.salaryRange.max });
    }

    // Skills filter
    if (filters.skills && filters.skills.length > 0) {
      queryBuilder.andWhere(
        '(candidate.primarySkills && :skills OR cvAnalysis.searchableSkills && :skills OR candidateSkills.standardizedName IN (:...skillNames))',
        { skills: filters.skills, skillNames: filters.skills }
      );
    }

    return queryBuilder.orderBy('candidate.yearsExperience', 'DESC').addOrderBy('candidate.createdAt', 'DESC');
  }

  private mapToResponseDto(candidate: Candidate): CandidateResponseDto {
    return {
      id: candidate.id,
      firstname: candidate.firstname,
      lastname: candidate.lastname,
      email: candidate.email,
      phoneNumber: candidate.phoneNumber,
      yearsExperience: candidate.yearsExperience,
      seniorityLevel: candidate.seniorityLevel,
      preferredWorkMode: candidate.preferredWorkMode,
      country: candidate.country,
      state: candidate.state,
      city: candidate.city,
      salaryExpectationMin: candidate.salaryExpectationMin,
      salaryExpectationMax: candidate.salaryExpectationMax,
      salaryCurrency: candidate.salaryCurrency,
      availabilityStatus: candidate.availabilityStatus,
      availableFrom: candidate.availableFrom,
      primarySkills: candidate.primarySkills || [],
      softSkills: candidate.softSkills || [],
      linkedinProfile: candidate.linkedinProfile,
      githubPortfolio: candidate.githubPortfolio,
      portfolioWebsite: candidate.portfolioWebsite,
      cvS3Key: candidate.cvS3Key,
      profilePhotoS3Key: candidate.profilePhotoS3Key,
      submissionId: candidate.submissionId,
      source: candidate.source,
      lastActive: candidate.lastActive,
      createdAt: candidate.createdAt,
      updatedAt: candidate.updatedAt,
      // Include related data if loaded
      cvAnalysis: candidate.cvAnalysis,
      candidateSkills: candidate.candidateSkills,
      workExperiences: candidate.workExperiences,
      projects: candidate.projects,
    };
  }
}