import { and, desc, eq } from "drizzle-orm";
import { getDb, type TrackyDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { createAuth } from "@/lib/auth";
import type {
  ApiKeyDTO,
  ApiKeyPermission,
  AuthorType,
  FolderDTO,
  NoteDTO,
  NoteRevisionDTO,
  SessionUser,
  SnippetDTO,
  WorkspaceDTO,
  WorkspaceSnapshot,
} from "@/lib/types";
import {
  deriveSummary,
  safeParseTags,
  sha256Hex,
  uid,
} from "@/lib/utils";

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Author-Type, X-Author-Name",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    },
  });
}

export function textResponse(
  text: string,
  contentType = "text/markdown; charset=utf-8",
  status = 200
): Response {
  return new Response(text, {
    status,
    headers: {
      "Content-Type": contentType,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Author-Type, X-Author-Name",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    },
  });
}

export function unauthorized(message = "Authentication required"): Response {
  return jsonResponse({ error: message }, 401);
}

export function forbidden(message = "Insufficient permissions"): Response {
  return jsonResponse({ error: message }, 403);
}

export async function getSessionUser(
  env: TrackyEnv,
  request: Request
): Promise<SessionUser | null> {
  try {
    const auth = createAuth(env, request.url);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return null;
    }
    return {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    };
  } catch {
    return null;
  }
}

export interface ApiAuthContext {
  authorName: string;
  authorType: AuthorType;
  keyId?: string;
  mode: "session" | "api_key";
  permissions: ApiKeyPermission;
  user: SessionUser;
  workspaceId?: string;
}

export async function resolveAuthContext(
  env: TrackyEnv,
  request: Request
): Promise<ApiAuthContext | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const rawKey = authHeader.slice(7).trim();
    if (!rawKey.startsWith("nty_")) {
      return null;
    }
    const db = getDb(env.DB);
    const keyHash = await sha256Hex(rawKey);
    const [keyRow] = await db
      .select()
      .from(schema.apiKeys)
      .where(eq(schema.apiKeys.keyHash, keyHash))
      .limit(1);

    if (!keyRow) {
      return null;
    }

    const [owner] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, keyRow.userId))
      .limit(1);

    if (!owner) {
      return null;
    }

    // Best-effort lastUsedAt update
    const nowIso = new Date().toISOString();
    await db
      .update(schema.apiKeys)
      .set({ lastUsedAt: nowIso })
      .where(eq(schema.apiKeys.id, keyRow.id));

    const headerAuthorType = request.headers.get("x-author-type");
    const headerAuthorName = request.headers.get("x-author-name");

    return {
      mode: "api_key",
      keyId: keyRow.id,
      workspaceId: keyRow.workspaceId,
      permissions:
        keyRow.permissions === "read" ? "read" : "read_write",
      user: { id: owner.id, name: owner.name, email: owner.email },
      authorType: headerAuthorType === "human" ? "human" : "ai",
      authorName: headerAuthorName?.trim() || keyRow.name || "AI Agent",
    };
  }

  const user = await getSessionUser(env, request);
  if (!user) {
    return null;
  }

  const headerAuthorType = request.headers.get("x-author-type");
  const headerAuthorName = request.headers.get("x-author-name");

  return {
    mode: "session",
    permissions: "read_write",
    user,
    authorType: headerAuthorType === "ai" ? "ai" : "human",
    authorName: headerAuthorName?.trim() || user.name || "Human",
  };
}

export async function assertWorkspaceAccess(
  db: TrackyDb,
  workspaceId: string,
  userId: string
): Promise<boolean> {
  const [ws] = await db
    .select({ id: schema.workspaces.id })
    .from(schema.workspaces)
    .where(
      and(
        eq(schema.workspaces.id, workspaceId),
        eq(schema.workspaces.ownerId, userId)
      )
    )
    .limit(1);
  return Boolean(ws);
}

export function mapWorkspace(
  row: typeof schema.workspaces.$inferSelect
): WorkspaceDTO {
  return {
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    isDemo: row.isDemo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapFolder(
  row: typeof schema.folders.$inferSelect
): FolderDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    color: row.color,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

export function mapNote(row: typeof schema.notes.$inferSelect): NoteDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    folderId: row.folderId ?? null,
    title: row.title,
    content: row.content,
    summary: row.summary,
    tags: safeParseTags(row.tagsJson),
    isPinned: row.isPinned,
    isArchived: row.isArchived,
    isTemplate: row.isTemplate,
    authorType: row.authorType === "ai" ? "ai" : "human",
    authorName: row.authorName,
    shareSlug: row.shareSlug ?? null,
    isPublic: row.isPublic,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapRevision(
  row: typeof schema.noteRevisions.$inferSelect
): NoteRevisionDTO {
  return {
    id: row.id,
    noteId: row.noteId,
    workspaceId: row.workspaceId,
    version: row.version,
    title: row.title,
    content: row.content,
    authorType: row.authorType === "ai" ? "ai" : "human",
    authorName: row.authorName,
    changeSummary: row.changeSummary,
    createdAt: row.createdAt,
  };
}

export function mapSnippet(
  row: typeof schema.snippets.$inferSelect
): SnippetDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    language: row.language,
    content: row.content,
    tags: safeParseTags(row.tagsJson),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapApiKey(
  row: typeof schema.apiKeys.$inferSelect
): ApiKeyDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    keyPrefix: row.keyPrefix,
    permissions: row.permissions === "read" ? "read" : "read_write",
    lastUsedAt: row.lastUsedAt ?? null,
    createdAt: row.createdAt,
  };
}

export async function recordNoteRevision(
  db: TrackyDb,
  params: {
    authorName: string;
    authorType: AuthorType;
    changeSummary: string;
    content: string;
    noteId: string;
    title: string;
    version: number;
    workspaceId: string;
  }
) {
  await db.insert(schema.noteRevisions).values({
    id: uid("rev"),
    noteId: params.noteId,
    workspaceId: params.workspaceId,
    version: params.version,
    title: params.title,
    content: params.content,
    authorType: params.authorType,
    authorName: params.authorName,
    changeSummary: params.changeSummary,
    createdAt: new Date().toISOString(),
  });
}

export async function seedDefaultWorkspace(
  db: TrackyDb,
  ownerId: string,
  ownerName: string,
  workspaceName = "Personal Notepad",
  isDemo = false
): Promise<WorkspaceDTO> {
  const nowIso = new Date().toISOString();
  const wsId = uid("ws");

  await db.insert(schema.workspaces).values({
    id: wsId,
    ownerId,
    name: workspaceName,
    isDemo,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const folderInbox = uid("fld");
  const folderAi = uid("fld");
  const folderProjects = uid("fld");
  const folderTemplates = uid("fld");

  await db.insert(schema.folders).values([
    {
      id: folderInbox,
      workspaceId: wsId,
      name: "Inbox",
      color: "#3072e3",
      sortOrder: 0,
      createdAt: nowIso,
    },
    {
      id: folderAi,
      workspaceId: wsId,
      name: "AI Context & Specs",
      color: "#08aeea",
      sortOrder: 1,
      createdAt: nowIso,
    },
    {
      id: folderProjects,
      workspaceId: wsId,
      name: "Projects",
      color: "#10b981",
      sortOrder: 2,
      createdAt: nowIso,
    },
    {
      id: folderTemplates,
      workspaceId: wsId,
      name: "Templates",
      color: "#8b5cf6",
      sortOrder: 3,
      createdAt: nowIso,
    },
  ]);

  const welcomeId = uid("nt");
  const welcomeContent = `# Welcome to Notey

A versatile, calm Markdown notepad built for **both humans and AI agents**.

## Quick Checklist
- [x] Create your Notey workspace
- [ ] Write or paste your first note in Markdown
- [ ] Generate an API key in **AI & API** settings
- [ ] Connect your AI agent via **REST API** or **MCP Server**

## How Humans & AI Work Together
- **Human edits** are tagged with your name and saved automatically.
- **AI edits** via REST API or MCP are tagged with \`AI\` and the agent name.
- Every edit saves a **Version History** snapshot so you can compare or restore anytime.
- Share any note publicly with a clean read-only link or raw \`.md\` URL.

\`\`\`bash
# List notes using your API key
curl -H "Authorization: Bearer nty_YOUR_KEY" \\
  https://notey.exohastport.workers.dev/api/notes
\`\`\``;

  const aiNoteId = uid("nt");
  const aiNoteContent = `# AI Working Memory & Project Brief

Use this note as shared context between you and your AI assistants.

## Current Goals
- Keep product specs short, structured, and easy to append
- Capture decisions with clear owners and dates
- Let AI append summaries, checklists, and research findings

## Agent Instructions
1. Read this note before starting a task.
2. Append updates under **Log** using \`POST /api/notes/{id}/append\`.
3. Never delete human-written requirements without creating a revision note.

## Log
- [ ] Add initial architecture notes here`;

  const tplMeetingId = uid("nt");
  const tplMeetingContent = `# Meeting Notes — [Topic]

**Date:** YYYY-MM-DD  
**Participants:** Human, AI Assistant

## Agenda
- Item 1
- Item 2

## Key Decisions
- Decision 1

## Action Items
- [ ] Owner — Task description
- [ ] AI — Follow-up summary or draft`;

  const tplSpecId = uid("nt");
  const tplSpecContent = `# Feature Spec — [Feature Name]

## Problem
Briefly describe what problem we are solving.

## Proposed Solution
- Core user flow
- Edge cases to handle

## Checklist
- [ ] Database schema updated
- [ ] API endpoint implemented
- [ ] UI verified on mobile & desktop`;

  await db.insert(schema.notes).values([
    {
      id: welcomeId,
      workspaceId: wsId,
      folderId: folderInbox,
      title: "Welcome to Notey",
      content: welcomeContent,
      summary: deriveSummary(welcomeContent),
      tagsJson: JSON.stringify(["guide", "welcome", "ai"]),
      isPinned: true,
      isArchived: false,
      isTemplate: false,
      authorType: "human",
      authorName: ownerName || "Human",
      isPublic: false,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: aiNoteId,
      workspaceId: wsId,
      folderId: folderAi,
      title: "AI Working Memory",
      content: aiNoteContent,
      summary: deriveSummary(aiNoteContent),
      tagsJson: JSON.stringify(["ai", "context", "memory"]),
      isPinned: true,
      isArchived: false,
      isTemplate: false,
      authorType: "ai",
      authorName: "Notey Assistant",
      isPublic: false,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: tplMeetingId,
      workspaceId: wsId,
      folderId: folderTemplates,
      title: "Template: Meeting Notes",
      content: tplMeetingContent,
      summary: deriveSummary(tplMeetingContent),
      tagsJson: JSON.stringify(["template", "meeting"]),
      isPinned: false,
      isArchived: false,
      isTemplate: true,
      authorType: "human",
      authorName: ownerName || "Human",
      isPublic: false,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: tplSpecId,
      workspaceId: wsId,
      folderId: folderTemplates,
      title: "Template: Feature Spec",
      content: tplSpecContent,
      summary: deriveSummary(tplSpecContent),
      tagsJson: JSON.stringify(["template", "spec"]),
      isPinned: false,
      isArchived: false,
      isTemplate: true,
      authorType: "human",
      authorName: ownerName || "Human",
      isPublic: false,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ]);

  await recordNoteRevision(db, {
    noteId: welcomeId,
    workspaceId: wsId,
    version: 1,
    title: "Welcome to Notey",
    content: welcomeContent,
    authorType: "human",
    authorName: ownerName || "Human",
    changeSummary: "Initial starter note",
  });

  await recordNoteRevision(db, {
    noteId: aiNoteId,
    workspaceId: wsId,
    version: 1,
    title: "AI Working Memory",
    content: aiNoteContent,
    authorType: "ai",
    authorName: "Notey Assistant",
    changeSummary: "Seeded AI shared context template",
  });

  await db.insert(schema.snippets).values([
    {
      id: uid("snp"),
      workspaceId: wsId,
      title: "AI Summarize Prompt",
      language: "markdown",
      content:
        "Summarize the note above into:\n1. **TL;DR** (2 sentences max)\n2. **Key Decisions**\n3. **Action Items** formatted as `- [ ]` checklists.",
      tagsJson: JSON.stringify(["prompt", "summary"]),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: uid("snp"),
      workspaceId: wsId,
      title: "REST Append Note (curl)",
      language: "bash",
      content: `curl -X POST https://notey.exohastport.workers.dev/api/notes/NOTE_ID/append \\\n  -H "Authorization: Bearer nty_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"text":"\\n- [ ] Added by AI agent","authorName":"My Agent"}'`,
      tagsJson: JSON.stringify(["api", "curl"]),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ]);

  return {
    id: wsId,
    ownerId,
    name: workspaceName,
    isDemo,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function loadWorkspaceSnapshot(
  env: TrackyEnv,
  user: SessionUser,
  requestedWorkspaceId?: string | null
): Promise<WorkspaceSnapshot> {
  const db = getDb(env.DB);
  let wsRows = await db
    .select()
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, user.id))
    .orderBy(desc(schema.workspaces.createdAt));

  if (wsRows.length === 0) {
    await seedDefaultWorkspace(db, user.id, user.name, "Personal Notepad", false);
    wsRows = await db
      .select()
      .from(schema.workspaces)
      .where(eq(schema.workspaces.ownerId, user.id))
      .orderBy(desc(schema.workspaces.createdAt));
  }

  const activeWs =
    wsRows.find((w) => w.id === requestedWorkspaceId) ?? wsRows[0];

  const [folderRows, noteRows, snippetRows, apiKeyRows] = await Promise.all([
    db
      .select()
      .from(schema.folders)
      .where(eq(schema.folders.workspaceId, activeWs.id))
      .orderBy(schema.folders.sortOrder, schema.folders.createdAt),
    db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.workspaceId, activeWs.id))
      .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt)),
    db
      .select()
      .from(schema.snippets)
      .where(eq(schema.snippets.workspaceId, activeWs.id))
      .orderBy(desc(schema.snippets.updatedAt)),
    db
      .select()
      .from(schema.apiKeys)
      .where(eq(schema.apiKeys.workspaceId, activeWs.id))
      .orderBy(desc(schema.apiKeys.createdAt)),
  ]);

  return {
    user,
    workspace: mapWorkspace(activeWs),
    workspaces: wsRows.map(mapWorkspace),
    folders: folderRows.map(mapFolder),
    notes: noteRows.map(mapNote),
    snippets: snippetRows.map(mapSnippet),
    apiKeys: apiKeyRows.map(mapApiKey),
  };
}
