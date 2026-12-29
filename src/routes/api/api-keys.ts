import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { generateApiKey, sha256Hex, uid } from "@/lib/utils";
import {
  assertWorkspaceAccess,
  getSessionUser,
  jsonResponse,
  mapApiKey,
  unauthorized,
} from "@/lib/workspace-data";

const createSchema = z.object({
  name: z.string().min(1).max(80),
  permissions: z.enum(["read", "read_write"]).default("read_write"),
  workspaceId: z.string().min(1),
});

export const Route = createFileRoute("/api/api-keys")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const user = await getSessionUser(typedEnv, request);
        if (!user) {
          return unauthorized();
        }
        const url = new URL(request.url);
        const wsId = url.searchParams.get("workspaceId");
        if (!wsId) {
          return jsonResponse({ error: "workspaceId required" }, 400);
        }
        const db = getDb(typedEnv.DB);
        if (!(await assertWorkspaceAccess(db, wsId, user.id))) {
          return jsonResponse({ error: "Workspace not found" }, 404);
        }
        const rows = await db
          .select()
          .from(schema.apiKeys)
          .where(eq(schema.apiKeys.workspaceId, wsId))
          .orderBy(desc(schema.apiKeys.createdAt));
        return jsonResponse({ apiKeys: rows.map(mapApiKey) });
      },
      POST: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const user = await getSessionUser(typedEnv, request);
        if (!user) {
          return unauthorized();
        }
        const parsed = createSchema.safeParse(await request.json());
        if (!parsed.success) {
          return jsonResponse({ error: "Invalid API key payload" }, 400);
        }
        const db = getDb(typedEnv.DB);
        if (!(await assertWorkspaceAccess(db, parsed.data.workspaceId, user.id))) {
          return jsonResponse({ error: "Workspace not found" }, 404);
        }
        const { fullKey, keyPrefix } = generateApiKey();
        const keyHash = await sha256Hex(fullKey);
        const row = {
          id: uid("key"),
          workspaceId: parsed.data.workspaceId,
          userId: user.id,
          name: parsed.data.name.trim(),
          keyPrefix,
          keyHash,
          permissions: parsed.data.permissions,
          lastUsedAt: null,
          createdAt: new Date().toISOString(),
        };
        await db.insert(schema.apiKeys).values(row);
        return jsonResponse(
          {
            apiKey: mapApiKey(row),
            secretKey: fullKey,
          },
          201
        );
      },
      DELETE: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const user = await getSessionUser(typedEnv, request);
        if (!user) {
          return unauthorized();
        }
        const url = new URL(request.url);
        const id = url.searchParams.get("id");
        if (!id) {
          return jsonResponse({ error: "id required" }, 400);
        }
        const db = getDb(typedEnv.DB);
        const [existing] = await db
          .select()
          .from(schema.apiKeys)
          .where(eq(schema.apiKeys.id, id))
          .limit(1);
        if (!existing || existing.userId !== user.id) {
          return jsonResponse({ error: "API key not found" }, 404);
        }
        await db.delete(schema.apiKeys).where(eq(schema.apiKeys.id, id));
        return jsonResponse({ ok: true });
      },
    },
  },
});
