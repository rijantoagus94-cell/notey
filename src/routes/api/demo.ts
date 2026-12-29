import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { createAuth } from "@/lib/auth";
import { seedDefaultWorkspace } from "@/lib/workspace-data";

const DEMO_EMAIL = "demo@notey.app";
const DEMO_PASSWORD = "NoteyDemoPassword123!";
const DEMO_NAME = "Alex Rivera";

export const Route = createFileRoute("/api/demo")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const auth = createAuth(typedEnv, request.url);
        const db = getDb(typedEnv.DB);

        let authRes: Response;
        try {
          authRes = await auth.api.signInEmail({
            body: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
            asResponse: true,
          });
          if (!authRes.ok) {
            authRes = await auth.api.signUpEmail({
              body: {
                email: DEMO_EMAIL,
                password: DEMO_PASSWORD,
                name: DEMO_NAME,
              },
              asResponse: true,
            });
          }
        } catch {
          authRes = await auth.api.signUpEmail({
            body: {
              email: DEMO_EMAIL,
              password: DEMO_PASSWORD,
              name: DEMO_NAME,
            },
            asResponse: true,
          });
        }

        if (!authRes.ok) {
          const text = await authRes.text();
          return new Response(
            JSON.stringify({ error: "Demo login failed", details: text }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" },
            }
          );
        }

        const cloned = authRes.clone();
        const data = (await cloned.json().catch(() => null)) as {
          user?: { id: string };
        } | null;

        if (data?.user?.id) {
          const existing = await db
            .select({ id: schema.workspaces.id })
            .from(schema.workspaces)
            .where(eq(schema.workspaces.ownerId, data.user.id))
            .limit(1);
          if (existing.length === 0) {
            await seedDefaultWorkspace(
              db,
              data.user.id,
              DEMO_NAME,
              "Notey Demo Workspace",
              true
            );
          }
        }

        const headers = new Headers();
        headers.set("Content-Type", "application/json");
        const setCookie = authRes.headers.get("set-cookie");
        if (setCookie) {
          headers.set("Set-Cookie", setCookie);
        }

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers,
        });
      },
    },
  },
});
