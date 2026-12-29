import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { uid } from "@/lib/utils";
import {
  assertWorkspaceAccess,
  forbidden,
  jsonResponse,
  mapFolder,
  resolveAuthContext,
  unauthorized,
} from "@/lib/workspace-data";

const createSchema = z.object({
  color: z.string().min(4).max(16).default("#3072e3"),
  name: z.string().min(1).max(60),
  workspaceId: z.string().min(1).optional(),
});

const patchSchema = z.object({
  color: z.string().min(4).max(16).optional(),
  id: z.string().min(1),
  name: z.string().min(1).max(60).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const Route = createFileRoute("/api/folders")({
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
          .from(schema.folders)
          .where(eq(schema.folders.workspaceId, wsId))
          .orderBy(asc(schema.folders.sortOrder), asc(schema.folders.createdAt));
        return jsonResponse({ folders: rows.map(mapFolder) });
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
          return jsonResponse({ error: "Invalid folder payload" }, 400);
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
        const existing = await db
          .select({ id: schema.folders.id })
          .from(schema.folders)
          .where(eq(schema.folders.workspaceId, wsId));
        const nowIso = new Date().toISOString();
        const row = {
          id: uid("fld"),
          workspaceId: wsId,
          name: parsed.data.name.trim(),
          color: parsed.data.color,
          sortOrder: existing.length,
          createdAt: nowIso,
        };
        await db.insert(schema.folders).values(row);
        return jsonResponse({ folder: mapFolder(row) }, 201);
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
          return jsonResponse({ error: "Invalid folder payload" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.folders)
          .where(eq(schema.folders.id, parsed.data.id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Folder not found" }, 404);
        }
        if (ctx.mode === "api_key" && ctx.workspaceId !== existing.workspaceId) {
          return forbidden();
        }
        const [updated] = await db
          .update(schema.folders)
          .set({
            name: parsed.data.name?.trim() ?? existing.name,
            color: parsed.data.color ?? existing.color,
            sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
          })
          .where(
            and(
              eq(schema.folders.id, existing.id),
              eq(schema.folders.workspaceId, existing.workspaceId)
            )
          )
          .returning();
        return jsonResponse({ folder: mapFolder(updated) });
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
          .from(schema.folders)
          .where(eq(schema.folders.id, id))
          .limit(1);
        if (
          !existing ||
          !(await assertWorkspaceAccess(db, existing.workspaceId, ctx.user.id))
        ) {
          return jsonResponse({ error: "Folder not found" }, 404);
        }
        await db.delete(schema.folders).where(eq(schema.folders.id, id));
        return jsonResponse({ ok: true });
      },
    },
  },
});
