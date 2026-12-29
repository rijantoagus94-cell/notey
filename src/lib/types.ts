export type AuthorType = "human" | "ai";
export type ApiKeyPermission = "read" | "read_write";

export interface SessionUser {
  email: string;
  id: string;
  name: string;
}

export interface WorkspaceDTO {
  createdAt: string;
  id: string;
  isDemo: boolean;
  name: string;
  ownerId: string;
  updatedAt: string;
}

export interface FolderDTO {
  color: string;
  createdAt: string;
  id: string;
  name: string;
  sortOrder: number;
  workspaceId: string;
}

export interface NoteDTO {
  authorName: string;
  authorType: AuthorType;
  content: string;
  createdAt: string;
  folderId: string | null;
  id: string;
  isArchived: boolean;
  isPinned: boolean;
  isPublic: boolean;
  isTemplate: boolean;
  shareSlug: string | null;
  summary: string;
  tags: string[];
  title: string;
  updatedAt: string;
  version: number;
  workspaceId: string;
}

export interface NoteRevisionDTO {
  authorName: string;
  authorType: AuthorType;
  changeSummary: string;
  content: string;
  createdAt: string;
  id: string;
  noteId: string;
  title: string;
  version: number;
  workspaceId: string;
}

export interface SnippetDTO {
  content: string;
  createdAt: string;
  id: string;
  language: string;
  tags: string[];
  title: string;
  updatedAt: string;
  workspaceId: string;
}

export interface ApiKeyDTO {
  createdAt: string;
  id: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  name: string;
  permissions: ApiKeyPermission;
  workspaceId: string;
}

export interface WorkspaceSnapshot {
  apiKeys: ApiKeyDTO[];
  folders: FolderDTO[];
  notes: NoteDTO[];
  snippets: SnippetDTO[];
  user: SessionUser;
  workspace: WorkspaceDTO;
  workspaces: WorkspaceDTO[];
}
