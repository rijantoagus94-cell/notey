import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { deriveSummary } from "@/lib/utils";
import {
  assertWorkspaceAccess,
  forbidden,
  jsonResponse,
  mapNote,
  mapRevision,
  recordNoteRevision,
  resolveAuthContext,
  unauthorized,
} from "@/lib/workspace-data";

const restoreSchema = z.object({
  revisionId: z.string().min(1),
});

export const Route = createFileRoute("/api/notes/$id/revisions")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        const db = getDb(typedEnv.DB);
        const [note] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, params.id))
          .limit(1);
        if (
          !note ||
          !(await assertWorkspaceAccess(db, note.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Note not found" }, 404);
        }
        const rows = await db
          .select()
          .from(schema.noteRevisions)
          .where(eq(schema.noteRevisions.noteId, note.id))
          .orderBy(desc(schema.noteRevisions.version));
        return jsonResponse({ revisions: rows.map(mapRevision) });
      },
      POST: async ({ request, params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        if (ctx.permissions !== "read_write") {
          return forbidden("API key is read-only");
        }
        const parsed = restoreSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "revisionId required" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [note] = await db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.id, params.id))
          .limit(1);
        if (
          !note ||
          !(await assertWorkspaceAccess(db, note.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Note not found" }, 404);
        }
        const [rev] = await db
          .select()
          .from(schema.noteRevisions)
          .where(
            and(
              eq(schema.noteRevisions.id, parsed.data.revisionId),
              eq(schema.noteRevisions.noteId, note.id)
            )
          )
          .limit(1);
        if (!rev) {
          return jsonResponse({ error: "Revision not found" }, 404);
        }

        const nextVersion = note.version + 1;
        const [updated] = await db
          .update(schema.notes)
          .set({
            title: rev.title,
            content: rev.content,
            summary: deriveSummary(rev.content),
            authorType: ctx.authorType,
            authorName: ctx.authorName,
            version: nextVersion,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.notes.id, note.id))
          .returning();

        await recordNoteRevision(db, {
          noteId: note.id,
          workspaceId: note.workspaceId,
          version: nextVersion,
          title: rev.title,
          content: rev.content,
          authorType: ctx.authorType,
          authorName: ctx.authorName,
          changeSummary: `Restored from v${rev.version}`,
        });

        return jsonResponse({ note: mapNote(updated) });
      },
    },
  },
});
