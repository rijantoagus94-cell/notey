import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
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
  recordNoteRevision,
  resolveAuthContext,
  unauthorized,
} from "@/lib/workspace-data";

const appendSchema = z.object({
  authorName: z.string().min(1).max(60).optional(),
  authorType: z.enum(["human", "ai"]).optional(),
  changeSummary: z.string().max(160).optional(),
  separator: z.string().default("\n\n"),
  text: z.string().min(1),
});

export const Route = createFileRoute("/api/notes/$id/append")({
  server: {
    handlers: {
      OPTIONS: () => jsonResponse({ ok: true }),
      POST: async ({ request, params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return unauthorized();
        }
        if (ctx.permissions !== "read_write") {
          return forbidden("API key is read-only");
        }
        const parsed = appendSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "Invalid append payload" }, 400);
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

        const nextContent = existing.content.trim()
          ? `${existing.content}${parsed.data.separator}${parsed.data.text}`
          : parsed.data.text;
        const nextVersion = existing.version + 1;
        const authorType = parsed.data.authorType ?? ctx.authorType;
        const authorName = parsed.data.authorName?.trim() || ctx.authorName;

        const [updated] = await db
          .update(schema.notes)
          .set({
            content: nextContent,
            summary: deriveSummary(nextContent),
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
          title: existing.title,
          content: nextContent,
          authorType,
          authorName,
          changeSummary:
            parsed.data.changeSummary ||
            (authorType === "ai"
              ? `Appended by ${authorName}`
              : "Appended content"),
        });

        return jsonResponse({ note: mapNote(updated) });
      },
    },
  },
});
