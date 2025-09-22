import { Controller, Get, Post, Body, Param, Query, HttpStatus, HttpCode } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { CandidateService, CandidateSearchFilters } from './candidate.service';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { CandidateResponseDto } from './dto/candidate-response.dto';
import { SeniorityLevel, WorkMode, AvailabilityStatus } from './entities/candidate.entity';

@ApiTags('candidates')
@Controller('candidates')
export class CandidateController {
  constructor(private readonly candidateService: CandidateService) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new candidate' })
  @ApiResponse({
    status: 201,
    description: 'Candidate created successfully',
    type: CandidateResponseDto
  })
  @ApiResponse({
    status: 409,
    description: 'Candidate with this email already exists'
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid input data'
  })
  async create(@Body() createCandidateDto: CreateCandidateDto): Promise<CandidateResponseDto> {
    console.log(createCandidateDto)
    return this.candidateService.create(createCandidateDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all candidates' })
  @ApiResponse({
    status: 200,
    description: 'List of all candidates',
    type: [CandidateResponseDto]
  })
  async findAll(): Promise<CandidateResponseDto[]> {
    return this.candidateService.findAll();
  }

  @Get('search')
  @ApiOperation({ summary: 'Search candidates with filters' })
  @ApiQuery({ name: 'skills', required: false, description: 'Comma-separated list of skills' })
  @ApiQuery({ name: 'country', required: false, description: 'Country filter' })
  @ApiQuery({ name: 'state', required: false, description: 'State filter' })
  @ApiQuery({ name: 'city', required: false, description: 'City filter' })
  @ApiQuery({ name: 'minYears', required: false, description: 'Minimum years of experience' })
  @ApiQuery({ name: 'maxYears', required: false, description: 'Maximum years of experience' })
  @ApiQuery({ name: 'seniorityLevel', required: false, enum: SeniorityLevel, description: 'Seniority level' })
  @ApiQuery({ name: 'workMode', required: false, enum: WorkMode, description: 'Work mode preference' })
  @ApiQuery({ name: 'availabilityStatus', required: false, enum: AvailabilityStatus, description: 'Availability status' })
  @ApiResponse({
    status: 200,
    description: 'Filtered candidates',
    type: [CandidateResponseDto]
  })
  async searchCandidates(
    @Query('skills') skills?: string,
    @Query('country') country?: string,
    @Query('state') state?: string,
    @Query('city') city?: string,
    @Query('minYears') minYears?: number,
    @Query('maxYears') maxYears?: number,
    @Query('seniorityLevel') seniorityLevel?: SeniorityLevel,
    @Query('workMode') workMode?: WorkMode,
    @Query('availabilityStatus') availabilityStatus?: AvailabilityStatus,
  ): Promise<CandidateResponseDto[]> {
    const filters: CandidateSearchFilters = {};

    if (skills) {
      filters.skills = skills.split(',').map(skill => skill.trim());
    }

    if (country || state || city) {
      filters.location = { country, state, city };
    }

    if (minYears !== undefined || maxYears !== undefined) {
      filters.experience = { minYears, maxYears };
    }

    if (seniorityLevel) {
      filters.seniorityLevel = [seniorityLevel];
    }

    if (workMode) {
      filters.workMode = [workMode];
    }

    if (availabilityStatus) {
      filters.availabilityStatus = [availabilityStatus];
    }

    return this.candidateService.findWithFilters(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a candidate by ID' })
  @ApiParam({ name: 'id', description: 'Candidate UUID' })
  @ApiResponse({
    status: 200,
    description: 'Candidate found',
    type: CandidateResponseDto
  })
  @ApiResponse({
    status: 404,
    description: 'Candidate not found'
  })
  async findOne(@Param('id') id: string): Promise<CandidateResponseDto> {
    return this.candidateService.findOne(id);
  }
}