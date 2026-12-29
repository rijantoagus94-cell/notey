import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { uid } from "@/lib/utils";
import {
  assertWorkspaceAccess,
  forbidden,
  jsonResponse,
  mapSnippet,
  resolveAuthContext,
  unauthorized,
} from "@/lib/workspace-data";

const createSchema = z.object({
  content: z.string().min(1),
  language: z.string().min(1).max(32).default("markdown"),
  tags: z.array(z.string()).default([]),
  title: z.string().min(1).max(100),
  workspaceId: z.string().min(1).optional(),
});

const patchSchema = z.object({
  content: z.string().optional(),
  id: z.string().min(1),
  language: z.string().min(1).max(32).optional(),
  tags: z.array(z.string()).optional(),
  title: z.string().min(1).max(100).optional(),
});

export const Route = createFileRoute("/api/snippets")({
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
          .from(schema.snippets)
          .where(eq(schema.snippets.workspaceId, wsId))
          .orderBy(desc(schema.snippets.updatedAt));
        return jsonResponse({ snippets: rows.map(mapSnippet) });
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
          return jsonResponse({ error: "Invalid snippet payload" }, 400);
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
        const row = {
          id: uid("snp"),
          workspaceId: wsId,
          title: parsed.data.title.trim(),
          language: parsed.data.language,
          content: parsed.data.content,
          tagsJson: JSON.stringify(
            parsed.data.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
          ),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await db.insert(schema.snippets).values(row);
        return jsonResponse({ snippet: mapSnippet(row) }, 201);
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
          return jsonResponse({ error: "Invalid snippet payload" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.snippets)
          .where(eq(schema.snippets.id, parsed.data.id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Snippet not found" }, 404);
        }
        const [updated] = await db
          .update(schema.snippets)
          .set({
            title: parsed.data.title?.trim() ?? existing.title,
            language: parsed.data.language ?? existing.language,
            content: parsed.data.content ?? existing.content,
            tagsJson: parsed.data.tags
              ? JSON.stringify(
                  parsed.data.tags
                    .map((t) => t.trim().toLowerCase())
                    .filter(Boolean)
                )
              : existing.tagsJson,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.snippets.id, existing.id))
          .returning();
        return jsonResponse({ snippet: mapSnippet(updated) });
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
          .from(schema.snippets)
          .where(eq(schema.snippets.id, id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Snippet not found" }, 404);
        }
        await db.delete(schema.snippets).where(eq(schema.snippets.id, id));
        return jsonResponse({ ok: true });
      },
    },
  },
});
