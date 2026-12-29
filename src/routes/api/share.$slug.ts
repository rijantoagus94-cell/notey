import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { jsonResponse, mapNote } from "@/lib/workspace-data";

export const Route = createFileRoute("/api/share/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const db = getDb(typedEnv.DB);
        const [row] = await db
          .select()
          .from(schema.notes)
          .where(
            and(
              eq(schema.notes.shareSlug, params.slug),
              eq(schema.notes.isPublic, true)
            )
          )
          .limit(1);
        if (!row) {
          return jsonResponse({ error: "Shared note not found" }, 404);
        }
        return jsonResponse({ note: mapNote(row) });
      },
    },
  },
});
