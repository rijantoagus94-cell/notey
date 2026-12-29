import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import {
  deriveSummary,
  generateShareSlug,
  safeParseTags,
  uid,
} from "@/lib/utils";
import {
  assertWorkspaceAccess,
  forbidden,
  jsonResponse,
  mapNote,
  recordNoteRevision,
  resolveAuthContext,
  unauthorized,
} from "@/lib/workspace-data";

const createSchema = z.object({
  authorName: z.string().min(1).max(60).optional(),
  authorType: z.enum(["human", "ai"]).optional(),
  content: z.string().default(""),
  folderId: z.string().nullable().optional(),
  isPinned: z.boolean().default(false),
  isTemplate: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  title: z.string().min(1).max(200).default("Untitled Note"),
  workspaceId: z.string().min(1).optional(),
});

const patchSchema = z.object({
  authorName: z.string().min(1).max(60).optional(),
  authorType: z.enum(["human", "ai"]).optional(),
  changeSummary: z.string().max(160).optional(),
  content: z.string().optional(),
  folderId: z.string().nullable().optional(),
  id: z.string().min(1),
  isArchived: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  isTemplate: z.boolean().optional(),
  saveRevision: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  title: z.string().min(1).max(200).optional(),
});

export const Route = createFileRoute("/api/notes")({
  server: {
    handlers: {
      OPTIONS: () => jsonResponse({ ok: true }),
      GET: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        const url = new URL(request.url);
        const wsId =
          ctx.mode === "api_key"
            ? ctx.workspaceId
            : url.searchParams.get("workspaceId");
        if (!wsId) {
          return jsonResponse({ error: "workspaceId required" }, 400);
        }
        const db = getDb(typedEnv.DB);
        if (!(await assertWorkspaceAccess(db, wsId, ctx.user.id))) {
          return jsonResponse({ error: "Workspace not found" }, 404);
        }
        const rows = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.workspaceId, wsId))
          .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt));

        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        const folderId = url.searchParams.get("folderId");
        const tag = (url.searchParams.get("tag") || "").trim().toLowerCase();
        const pinnedParam = url.searchParams.get("pinned");
        const archivedParam = url.searchParams.get("archived");
        const templateParam = url.searchParams.get("template");

        const filtered = rows
          .map(mapNote)
          .filter((note) => {
            if (folderId && note.folderId !== folderId) {
              return false;
            }
            if (tag && !note.tags.includes(tag)) {
              return false;
            }
            if (pinnedParam === "true" && !note.isPinned) {
              return false;
            }
            if (archivedParam === "true" && !note.isArchived) {
              return false;
            }
            if (archivedParam === "false" && note.isArchived) {
              return false;
            }
            if (templateParam === "true" && !note.isTemplate) {
              return false;
            }
            if (templateParam === "false" && note.isTemplate) {
              return false;
            }
            if (q) {
              const hay =
                `${note.title}\n${note.content}\n${note.tags.join(" ")}`.toLowerCase();
              return hay.includes(q);
            }
            return true;
          });

        return jsonResponse({ notes: filtered, count: filtered.length });
      },
      POST: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        if (ctx.permissions !== "read_write") {
          return forbidden("API key is read-only");
        }
        const parsed = createSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "Invalid note payload" }, 400);
        }
        const wsId =
          ctx.mode === "api_key" ? ctx.workspaceId : parsed.data.workspaceId;
        if (!wsId) {
          return jsonResponse({ error: "workspaceId required" }, 400);
        }
        const db = getDb(typedEnv.DB);
        if (!(await assertWorkspaceAccess(db, wsId, ctx.user.id))) {
          return jsonResponse({ error: "Workspace not found" }, 404);
        }

        const nowIso = new Date().toISOString();
        const noteId = uid("nt");
        const authorType = parsed.data.authorType ?? ctx.authorType;
        const authorName = parsed.data.authorName?.trim() || ctx.authorName;
        const title = parsed.data.title.trim() || "Untitled Note";
        const content = parsed.data.content;
        const tags = parsed.data.tags
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);

        const row = {
          id: noteId,
          workspaceId: wsId,
          folderId: parsed.data.folderId ?? null,
          title,
          content,
          summary: deriveSummary(content),
          tagsJson: JSON.stringify(tags),
          isPinned: parsed.data.isPinned,
          isArchived: false,
          isTemplate: parsed.data.isTemplate,
          authorType,
          authorName,
          shareSlug: null,
          isPublic: false,
          version: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        await db.insert(schema.notes).values(row);
        await recordNoteRevision(db, {
          noteId,
          workspaceId: wsId,
          version: 1,
          title,
          content,
          authorType,
          authorName,
          changeSummary:
            authorType === "ai" ? "Created by AI agent" : "Initial draft",
        });

        return jsonResponse({ note: mapNote(row) }, 201);
      },
      PATCH: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        if (ctx.permissions !== "read_write") {
          return forbidden("API key is read-only");
        }
        const parsed = patchSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "Invalid note update payload" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, parsed.data.id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Note not found" }, 404);
        }
        if (ctx.mode === "api_key" && ctx.workspaceId !== existing.workspaceId) {
          return forbidden();
        }

        const nextTitle = parsed.data.title?.trim() ?? existing.title;
        const nextContent = parsed.data.content ?? existing.content;
        const contentChanged =
          nextTitle !== existing.title || nextContent !== existing.content;
        const shouldSaveRevision =
          parsed.data.saveRevision ??
          (contentChanged && (ctx.mode === "api_key" || Boolean(parsed.data.changeSummary)));
        const nextVersion = shouldSaveRevision
          ? existing.version + 1
          : existing.version;
        const authorType = parsed.data.authorType ?? ctx.authorType;
        const authorName = parsed.data.authorName?.trim() || ctx.authorName;
        const nextTags = parsed.data.tags
          ? parsed.data.tags
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean)
          : safeParseTags(existing.tagsJson);

        let nextShareSlug = existing.shareSlug;
        if (parsed.data.isPublic && !nextShareSlug) {
          nextShareSlug = generateShareSlug();
        }

        const nowIso = new Date().toISOString();
        const [updated] = await db
          .update(schema.notes)
          .set({
            title: nextTitle,
            content: nextContent,
            summary: deriveSummary(nextContent),
            folderId:
              parsed.data.folderId === undefined
                ? existing.folderId
                : parsed.data.folderId,
            tagsJson: JSON.stringify(nextTags),
            isPinned: parsed.data.isPinned ?? existing.isPinned,
            isArchived: parsed.data.isArchived ?? existing.isArchived,
            isTemplate: parsed.data.isTemplate ?? existing.isTemplate,
            isPublic: parsed.data.isPublic ?? existing.isPublic,
            shareSlug: nextShareSlug,
            authorType: contentChanged ? authorType : existing.authorType,
            authorName: contentChanged ? authorName : existing.authorName,
            version: nextVersion,
            updatedAt: nowIso,
          })
          .where(eq(schema.notes.id, existing.id))
          .returning();

        if (shouldSaveRevision) {
          await recordNoteRevision(db, {
            noteId: existing.id,
            workspaceId: existing.workspaceId,
            version: nextVersion,
            title: nextTitle,
            content: nextContent,
            authorType,
            authorName,
            changeSummary:
              parsed.data.changeSummary ||
              (authorType === "ai" ? "Updated by AI agent" : "Saved snapshot"),
          });
        }

        return jsonResponse({ note: mapNote(updated) });
      },
      DELETE: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        if (ctx.permissions !== "read_write") {
          return forbidden("API key is read-only");
        }
        const url = new URL(request.url);
        const id = url.searchParams.get("id");
        if (!id) {
          return jsonResponse({ error: "id required" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Note not found" }, 404);
        }
        await db.delete(schema.notes).where(eq(schema.notes.id, id));
        return jsonResponse({ ok: true });
      },
    },
  },
});
