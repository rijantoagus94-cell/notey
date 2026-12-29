import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import {
  assertWorkspaceAccess,
  getSessionUser,
  jsonResponse,
  loadWorkspaceSnapshot,
  seedDefaultWorkspace,
  unauthorized,
} from "@/lib/workspace-data";

const createSchema = z.object({
  name: z.string().min(1).max(80),
});

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
});

export const Route = createFileRoute("/api/workspace")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const user = await getSessionUser(typedEnv, request);
        if (!user) {
          return unauthorized();
        }
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        const snapshot = await loadWorkspaceSnapshot(
          typedEnv,
          user,
          workspaceId
        );
        return jsonResponse(snapshot);
      },
      POST: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const user = await getSessionUser(typedEnv, request);
        if (!user) {
          return unauthorized();
        }
        const parsed = createSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "Invalid workspace name" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const workspace = await seedDefaultWorkspace(
          db,
          user.id,
          user.name,
          parsed.data.name,
          false
        );
        return jsonResponse({ workspace }, 201);
      },
      PATCH: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const user = await getSessionUser(typedEnv, request);
        if (!user) {
          return unauthorized();
        }
        const parsed = patchSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "Invalid workspace payload" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const ok = await assertWorkspaceAccess(db, parsed.data.id, user.id);
        if (!ok) {
          return jsonResponse({ error: "Workspace not found" }, 404);
        }
        await db
          .update(schema.workspaces)
          .set({
            name: parsed.data.name,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.workspaces.id, parsed.data.id));
        return jsonResponse({ ok: true });
      },
    },
  },
});
