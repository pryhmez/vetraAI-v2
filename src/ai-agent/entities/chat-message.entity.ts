import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { ChatSession } from './chat-session.entity';

export enum MessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system'
}

export enum MessageType {
  QUERY = 'query',
  RESPONSE = 'response',
  CLARIFICATION = 'clarification',
  RECOMMENDATION = 'recommendation'
}

@Entity('chat_messages')
@Index(['sessionId', 'createdAt']) // Index for chronological message retrieval
export class ChatMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @Column({
    type: 'enum',
    enum: MessageRole,
    default: MessageRole.USER
  })
  role: MessageRole;

  @Column({
    type: 'enum',
    enum: MessageType,
    default: MessageType.QUERY
  })
  type: MessageType;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata?: {
    queryAnalysis?: any;
    candidateResults?: any[];
    processingTime?: number;
    confidence?: number;
    followUpQuestions?: string[];
    searchFilters?: any;
  };

  @Column({ name: 'candidate_results', type: 'text', array: true, nullable: true })
  candidateResults?: string[]; // Array of candidate IDs returned in this message

  @Column({ name: 'processing_time', type: 'integer', nullable: true })
  processingTime?: number; // Time taken to process this message in milliseconds

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => ChatSession, session => session.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: ChatSession;
}