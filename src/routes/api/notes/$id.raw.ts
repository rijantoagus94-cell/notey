import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import {
  assertWorkspaceAccess,
  resolveAuthContext,
  textResponse,
} from "@/lib/workspace-data";

export const Route = createFileRoute("/api/notes/$id/raw")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const db = getDb(typedEnv.DB);

        // Allow lookup by note ID or public share slug
        const [row] = await db
          .select()
          .from(schema.notes)
          .where(
            or(
              eq(schema.notes.id, params.id),
              eq(schema.notes.shareSlug, params.id)
            )
          )
          .limit(1);

        if (!row) {
          return textResponse("Note not found\n", "text/plain; charset=utf-8", 404);
        }

        if (row.isPublic) {
          return textResponse(row.content);
        }

        const ctx = await resolveAuthContext(typedEnv, request);
        if (!ctx) {
          return textResponse(
            "Authentication required\n",
            "text/plain; charset=utf-8",
            401
          );
        }
        if (!(await assertWorkspaceAccess(db, row.workspaceId, ctx.user.id))) {
          return textResponse("Forbidden\n", "text/plain; charset=utf-8", 403);
        }
        return textResponse(row.content);
      },
    },
  },
});
