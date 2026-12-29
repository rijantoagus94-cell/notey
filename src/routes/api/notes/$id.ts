import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import {
  deriveSummary,
  generateShareSlug,
  safeParseTags,
} from "@/lib/utils";
import {
  assertWorkspaceAccess,
  forbidden,
  jsonResponse,
  mapNote,
  recordNoteRevision,
  resolveAuthContext,
  textResponse,
  unauthorized,
} from "@/lib/workspace-data";

const patchSchema = z.object({
  authorName: z.string().min(1).max(60).optional(),
  authorType: z.enum(["human", "ai"]).optional(),
  changeSummary: z.string().max(160).optional(),
  content: z.string().optional(),
  folderId: z.string().nullable().optional(),
  isArchived: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  title: z.string().min(1).max(200).optional(),
});

export const Route = createFileRoute("/api/notes/$id")({
  server: {
    handlers: {
      OPTIONS: () => jsonResponse({ ok: true }),
      GET: async ({ request, params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        const db = getDb(typedEnv.DB);
        const [row] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, params.id))
          .limit(1);
        if (
          !row ||
          !(await assertWorkspaceAccess(db, row.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Note not found" }, 404);
        }
        if (ctx.mode === "api_key" && ctx.workspaceId !== row.workspaceId) {
          return forbidden();
        }
        const url = new URL(request.url);
        if (url.searchParams.get("format") === "md") {
          return textResponse(`# ${row.title}\n\n${row.content}`);
        }
        return jsonResponse({ note: mapNote(row) });
      },
      PATCH: async ({ request, params }) => {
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
          return jsonResponse({ error: "Invalid note payload" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, params.id))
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
        const nextVersion = existing.version + 1;
        const authorType = parsed.data.authorType ?? ctx.authorType;
        const authorName = parsed.data.authorName?.trim() || ctx.authorName;
        const nextTags = parsed.data.tags
          ? parsed.data.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
          : safeParseTags(existing.tagsJson);
        let nextShareSlug = existing.shareSlug;
        if (parsed.data.isPublic && !nextShareSlug) {
          nextShareSlug = generateShareSlug();
        }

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
            isPublic: parsed.data.isPublic ?? existing.isPublic,
            shareSlug: nextShareSlug,
            authorType,
            authorName,
            version: nextVersion,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.notes.id, existing.id))
          .returning();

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
            (authorType === "ai" ? "Updated by AI agent" : "Updated note"),
        });

        return jsonResponse({ note: mapNote(updated) });
      },
      DELETE: async ({ request, params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        if (ctx.permissions !== "read_write") {
          return forbidden("API key is read-only");
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, params.id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Note not found" }, 404);
        }
        await db.delete(schema.notes).where(eq(schema.notes.id, params.id));
        return jsonResponse({ ok: true });
      },
    },
  },
});
