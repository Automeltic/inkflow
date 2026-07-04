export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  createdAt: Date;
}

export interface Team {
  id: string;
  name: string;
  ownerId: string;
  createdAt: Date;
}

export interface TeamMembership {
  userId: string;
  teamId: string;
  role: 'admin' | 'editor' | 'viewer';
}

export interface Document {
  id: string;
  title: string;
  teamId: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentPermission {
  documentId: string;
  userId: string;
  role: 'owner' | 'editor' | 'commenter' | 'viewer';
}

export interface Paragraph {
  id: string;
  documentId: string;
  orderIndex: number;
  content: string;
  versionId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ParagraphVersion {
  id: string;
  paragraphId: string;
  content: string;
  authorId: string;
  parentVersionId?: string;
  createdAt: Date;
}

export interface Operation {
  id: string;
  documentId: string;
  paragraphId: string;
  userId: string;
  operation: OTOperation;
  version: number;
  logicalClock: number;
  createdAt: Date;
}

export interface OTOperation {
  type: 'insert' | 'delete' | 'retain';
  position: number;
  content?: string;
  length?: number;
  paragraphId: string;
}

export interface Comment {
  id: string;
  documentId: string;
  paragraphId: string;
  authorId: string;
  body: string;
  resolved: boolean;
  createdAt: Date;
}

export interface Suggestion {
  id: string;
  paragraphId: string;
  originalText: string;
  suggestedText: string;
  explanation: string;
  confidence: number;
  type: 'grammar' | 'style' | 'narrative';
}

export interface Plugin {
  id: string;
  name: string;
  description: string;
  version: string;
  code: string;
  authorId: string;
  isOfficial: boolean;
  createdAt: Date;
}

export interface PluginInstance {
  id: string;
  documentId: string;
  pluginId: string;
  config: Record<string, unknown>;
  enabled: boolean;
  createdAt: Date;
}

export interface CursorInfo {
  userId: string;
  paragraphId: string;
  position: number;
  selectionStart?: number;
  selectionEnd?: number;
  color: string;
}

export interface AuthPayload {
  token: string;
  user: User;
}

export interface CloudStorageConfig {
  provider: 's3' | 'googledrive' | 'dropbox';
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
}
