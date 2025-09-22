import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { ChatMessage } from './chat-message.entity';

@Entity('chat_sessions')
export class ChatSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', nullable: true })
  userId?: string; // Optional user identification

  @Column({ name: 'session_name', nullable: true })
  sessionName?: string;

  @Column({ name: 'current_context', type: 'jsonb', nullable: true })
  currentContext?: {
    lastQuery?: string;
    searchFilters?: any;
    candidateResults?: string[];
    conversationStage?: string;
    userPreferences?: any;
  };

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'last_activity', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  lastActivity: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ChatMessage, message => message.session)
  messages?: ChatMessage[];
}