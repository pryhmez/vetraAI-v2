# AI-Powered Candidate Evaluation System

## Overview

The system has been completely redesigned to use AI for candidate evaluation instead of hardcoded scoring algorithms. This provides more intelligent, context-aware candidate matching.

## New Architecture

### 1. **Pre-filtering Phase**
- Database queries return top 50 candidates based on basic criteria
- Filters by skills, location, experience range, availability
- More lenient filtering to give AI more candidates to evaluate

### 2. **AI Evaluation Phase**
- **CandidateEvaluationService** processes candidates in batches of 5
- Configurable limit (default: 20 candidates max per request)
- AI evaluates each candidate against specific job requirements
- Returns detailed evaluations with scores, reasons, strengths, concerns

### 3. **Enhanced CV Analysis**
- **AI-Generated Summary**: Concise professional summary for each candidate
- **Key Strengths**: 3-5 main professional strengths
- **Career Highlights**: Major achievements with metrics
- Stored in database for fast retrieval during evaluation

## Key Components

### CandidateEvaluationService
```typescript
// Evaluates candidates using AI
evaluateCandidates(jobRequirements, candidates, maxCandidates)

// Returns detailed evaluation with:
- matchScore (0-100, AI-determined)
- matchReason (AI-generated explanation)
- strengths (AI-identified strengths)
- concerns (AI-identified concerns)  
- fitAssessment ('excellent' | 'good' | 'fair' | 'poor')
```

### Enhanced CV Processing
```typescript
// Now generates AI summary during CV processing
aiGeneratedSummary: "Senior React developer with 6 years experience..."
keyStrengths: ["Team leadership", "Performance optimization", "Scalable architecture"]
careerHighlights: ["Improved app performance by 40%", "Led team of 8 developers"]
```

### Updated Response Flow
1. **Query Processing** → Extract job requirements
2. **Skill Expansion** → Expand related skills  
3. **Pre-filtering** → Get top 50 candidates from DB
4. **AI Evaluation** → AI evaluates candidates intelligently
5. **Response Generation** → Natural language response with AI insights

## Configuration

### Evaluation Limits
```http
GET /ai-agent/config/evaluation-limits
POST /ai-agent/config/evaluation-limits
{
  "maxCandidates": 20
}
```

### Batch Processing
- Processes 5 candidates per AI request
- Configurable batch size for performance tuning
- Handles large candidate pools efficiently

## Response Format

### Enhanced Metadata
```json
{
  "metadata": {
    "totalCandidatesFound": 45,
    "candidatesEvaluated": 20,
    "averageMatchScore": 78,
    "evaluationSummary": "Strong candidate pool with 12 excellent matches...",
    "processingTime": 3500,
    "confidence": 0.89
  }
}
```

### AI-Enhanced Candidate Results
```json
{
  "candidates": [
    {
      "id": "uuid",
      "name": "John Doe",
      "matchScore": 92,
      "matchReason": "Excellent React and Node.js experience with proven leadership in fintech",
      "strengths": ["Expert in required technologies", "Leadership experience", "Industry fit"],
      "concerns": ["Salary expectations might be high"],
      "fitAssessment": "excellent",
      "aiConfidence": 0.94
    }
  ]
}
```

## Benefits

### 1. **Intelligent Matching**
- AI understands context and nuance
- Considers soft skills, culture fit, growth potential
- Adapts to different job requirements dynamically

### 2. **Detailed Insights**
- Specific reasons for candidate recommendations
- Clear strengths and concerns for each candidate
- Confidence scores for decision making

### 3. **Scalable Processing**
- Configurable limits for performance
- Batch processing for efficiency
- Fallback mechanisms for reliability

### 4. **Rich Candidate Profiles**
- AI-generated summaries for quick assessment
- Key strengths and career highlights
- Better data for evaluation decisions

## Testing

Use `test-ai-evaluation.http` to test:
- Basic job searches with AI evaluation
- Configuration changes
- Different job types and requirements
- Follow-up conversations with context

## Performance Considerations

- **Pre-filtering**: Reduces AI processing load
- **Batch Processing**: Optimizes API calls
- **Configurable Limits**: Balances quality vs speed
- **Caching**: CV summaries stored for reuse
- **Fallback Logic**: Ensures system reliability

## Future Enhancements

1. **Learning System**: Track successful hires to improve AI evaluation
2. **Custom Scoring**: Allow companies to define evaluation criteria
3. **Candidate Feedback**: Incorporate candidate preferences and feedback
4. **Advanced Filtering**: More sophisticated pre-filtering algorithms
5. **Real-time Updates**: Dynamic candidate scoring based on market changes