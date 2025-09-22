import { Injectable, BadRequestException } from '@nestjs/common';
import * as pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';

export interface ExtractionResult {
  text: string;
  confidence: number;
  pageCount?: number;
  wordCount: number;
  extractionMethod: 'pdf' | 'docx' | 'doc';
}

@Injectable()
export class TextExtractionService {

  async extractTextFromBuffer(buffer: Buffer, contentType: string, fileName: string): Promise<ExtractionResult> {
    try {
      switch (contentType) {
        case 'application/pdf':
          return await this.extractFromPDF(buffer);

        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
          return await this.extractFromDOCX(buffer);

        case 'application/msword':
          return await this.extractFromDOC(buffer);

        default:
          throw new BadRequestException(`Unsupported file type: ${contentType}`);
      }
    } catch (error) {
      throw new BadRequestException(`Text extraction failed: ${error.message}`);
    }
  }

  private async extractFromPDF(buffer: Buffer): Promise<ExtractionResult> {
    try {
      const data = await pdfParse(buffer);

      const text = this.cleanExtractedText(data.text);
      const wordCount = this.countWords(text);

      // Calculate confidence based on text quality
      const confidence = this.calculatePDFConfidence(text, data.numpages);

      return {
        text,
        confidence,
        pageCount: data.numpages,
        wordCount,
        extractionMethod: 'pdf',
      };
    } catch (error) {
      throw new BadRequestException(`PDF extraction failed: ${error.message}`);
    }
  }

  private async extractFromDOCX(buffer: Buffer): Promise<ExtractionResult> {
    try {
      const result = await mammoth.extractRawText({ buffer });

      const text = this.cleanExtractedText(result.value);
      const wordCount = this.countWords(text);

      // DOCX extraction is generally more reliable
      const confidence = this.calculateDOCXConfidence(text, result.messages);

      return {
        text,
        confidence,
        wordCount,
        extractionMethod: 'docx',
      };
    } catch (error) {
      throw new BadRequestException(`DOCX extraction failed: ${error.message}`);
    }
  }

  private async extractFromDOC(buffer: Buffer): Promise<ExtractionResult> {
    try {
      // For older .doc files, mammoth can still handle some cases
      const result = await mammoth.extractRawText({ buffer });

      const text = this.cleanExtractedText(result.value);
      const wordCount = this.countWords(text);

      // DOC extraction is less reliable
      const confidence = Math.max(0.6, this.calculateDOCXConfidence(text, result.messages) - 0.2);

      return {
        text,
        confidence,
        wordCount,
        extractionMethod: 'doc',
      };
    } catch (error) {
      throw new BadRequestException(`DOC extraction failed: ${error.message}`);
    }
  }

  private cleanExtractedText(text: string): string {
    return text
      // Remove excessive whitespace
      .replace(/\s+/g, ' ')
      // Remove special characters that might interfere with AI processing
      .replace(/[^\w\s\-.,@()]/g, ' ')
      // Remove multiple spaces
      .replace(/\s{2,}/g, ' ')
      // Trim
      .trim();
  }

  private countWords(text: string): number {
    return text.split(/\s+/).filter(word => word.length > 0).length;
  }

  private calculatePDFConfidence(text: string, pageCount: number): number {
    let confidence = 0.8; // Base confidence for PDF

    // Reduce confidence if text is too short for the number of pages
    const wordsPerPage = this.countWords(text) / pageCount;
    if (wordsPerPage < 50) {
      confidence -= 0.3; // Likely scanned PDF with poor OCR
    } else if (wordsPerPage < 100) {
      confidence -= 0.1;
    }

    // Check for common PDF extraction issues
    if (text.includes('�') || text.includes('???')) {
      confidence -= 0.2; // Encoding issues
    }

    // Check if text contains typical CV sections
    const cvSections = ['experience', 'education', 'skills', 'work', 'employment'];
    const foundSections = cvSections.filter(section =>
      text.toLowerCase().includes(section)
    ).length;

    if (foundSections >= 2) {
      confidence += 0.1;
    }

    return Math.max(0.1, Math.min(1.0, confidence));
  }

  private calculateDOCXConfidence(text: string, messages: any[]): number {
    let confidence = 0.9; // Base confidence for DOCX

    // Check for extraction warnings
    const warnings = messages.filter(msg => msg.type === 'warning');
    confidence -= warnings.length * 0.05;

    // Check text quality
    const wordCount = this.countWords(text);
    if (wordCount < 50) {
      confidence -= 0.3;
    } else if (wordCount < 100) {
      confidence -= 0.1;
    }

    return Math.max(0.1, Math.min(1.0, confidence));
  }

  // Utility method to detect if a CV might need OCR
  isLikelyScannedDocument(extractionResult: ExtractionResult): boolean {
    return (
      extractionResult.extractionMethod === 'pdf' &&
      extractionResult.confidence < 0.6 &&
      extractionResult.wordCount < 100
    );
  }

  // Method to extract key sections from text
  extractCVSections(text: string): { [key: string]: string } {
    const sections: { [key: string]: string } = {};
    const lowerText = text.toLowerCase();

    // Define section keywords and their variations
    const sectionPatterns = {
      experience: /(?:work\s+)?experience|employment\s+history|professional\s+experience/,
      education: /education|academic\s+background|qualifications/,
      skills: /skills|technical\s+skills|competencies|expertise/,
      projects: /projects|portfolio|work\s+samples/,
      certifications: /certifications?|certificates?|licenses?/,
      summary: /summary|profile|objective|about/,
    };

    // Try to extract each section
    Object.entries(sectionPatterns).forEach(([sectionName, pattern]) => {
      const match = lowerText.match(pattern);
      if (match) {
        const startIndex = match.index!;
        // Find the next section or end of text
        const nextSectionMatch = Object.values(sectionPatterns)
          .map(p => {
            const m = lowerText.substring(startIndex + 50).match(p);
            return m ? m.index! + startIndex + 50 : text.length;
          })
          .filter(idx => idx > startIndex)
          .sort((a, b) => a - b)[0] || text.length;

        sections[sectionName] = text.substring(startIndex, nextSectionMatch).trim();
      }
    });

    return sections;
  }
}