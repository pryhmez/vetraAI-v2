# Vetra AI - Interactive Job Recommendation System

An intelligent AI-powered job recommendation system built with NestJS that helps recruiters find the perfect candidates through conversational interactions.

## Features

- **Interactive AI Agent**: Conversational interface for job searches
- **Smart Candidate Matching**: AI-powered candidate recommendations
- **CV Analysis**: Automated CV parsing and skill extraction
- **Real-time Chat**: Dynamic conversation flow with iterative refinement
- **Advanced Filtering**: Location, experience, education level filters

## Tech Stack

- **Backend**: NestJS, TypeScript
- **Database**: PostgreSQL with TypeORM
- **API Documentation**: Swagger/OpenAPI
- **Validation**: class-validator, class-transformer

## Project Setup

### Prerequisites
- Node.js (v18 or higher)
- PostgreSQL database
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your database credentials
```

### Environment Variables

```env
DATABASE_URL=postgresql://username:password@localhost:5432/vetraai
PORT=3000
NODE_ENV=development
```

### Database Setup

Make sure your PostgreSQL database is running and accessible with the credentials in your `.env` file.

## Running the Application

```bash
# Development mode
npm run start:dev

# Production mode
npm run start:prod
```

The application will be available at:
- API: http://localhost:3000
- Swagger Documentation: http://localhost:3000/api

## API Endpoints

### Health Check
- `GET /health` - Service health status

### Candidates
- `POST /candidates` - Create a new candidate
- `GET /candidates` - Get all candidates
- `GET /candidates/:id` - Get candidate by ID

## Database Schema

### Candidates Table
- Basic candidate information (name, email, phone, etc.)
- Skills and experience data
- Location and work preferences
- CV file references

### CV Analyses Table
- Extracted CV text and metadata
- Parsed skills and experience
- Education and certifications
- Work history and projects

## Development

```bash
# Watch mode for development
npm run start:dev

# Run tests
npm run test

# Run e2e tests
npm run test:e2e

# Generate test coverage
npm run test:cov
```

## API Documentation

Once the application is running, visit http://localhost:3000/api to explore the interactive API documentation powered by Swagger.

## Project Structure

```
src/
├── candidate/           # Candidate management module
│   ├── dto/            # Data transfer objects
│   ├── entities/       # Database entities
│   ├── candidate.controller.ts
│   ├── candidate.service.ts
│   └── candidate.module.ts
├── cv-analysis/        # CV analysis module
│   ├── entities/       # CV analysis entities
│   └── cv-analysis.module.ts
├── config/             # Configuration files
│   └── database.config.ts
├── app.module.ts       # Main application module
└── main.ts            # Application entry point
```

## Next Steps

This is the basic scaffold. The next phases will include:
1. AI agent implementation for conversational job matching
2. CV processing and analysis services
3. Real-time chat functionality
4. Advanced recommendation algorithms