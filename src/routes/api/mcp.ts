import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { TrackyEnv } from "@/env";
import { deriveSummary, safeParseTags, uid } from "@/lib/utils";
import {
  assertWorkspaceAccess,
  jsonResponse,
  mapFolder,
  mapNote,
  mapSnippet,
  recordNoteRevision,
  resolveAuthContext,
} from "@/lib/workspace-data";

const MCP_PROTOCOL_VERSION = "2025-03-26";

const MCP_TOOLS = [
  {
    name: "list_notes",
    description:
      "List notes in the workspace. Optionally filter by folderId, tag, pinned, archived, or template.",
    inputSchema: {
      type: "object",
      properties: {
        folderId: { type: "string" },
        tag: { type: "string" },
        pinned: { type: "boolean" },
        archived: { type: "boolean" },
        template: { type: "boolean" },
        limit: { type: "number", description: "Max notes to return (default 50)" },
      },
    },
  },
  {
    name: "search_notes",
    description: "Search notes by keyword across titles, markdown content, and tags.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_note",
    description: "Get the full content and metadata of a single note by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "create_note",
    description:
      "Create a new Markdown note. Automatically attributes the author as AI and saves version 1.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string" },
        folderId: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        isPinned: { type: "boolean" },
        authorName: { type: "string" },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "update_note",
    description:
      "Update an existing note's title, content, tags, folder, or pin state. Automatically saves a version revision.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        content: { type: "string" },
        folderId: { type: ["string", "null"] },
        tags: { type: "array", items: { type: "string" } },
        isPinned: { type: "boolean" },
        changeSummary: { type: "string" },
        authorName: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "append_to_note",
    description:
      "Append Markdown text (e.g. summaries, checklists, research logs) to the end of an existing note.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        text: { type: "string" },
        separator: { type: "string" },
        changeSummary: { type: "string" },
        authorName: { type: "string" },
      },
      required: ["id", "text"],
    },
  },
  {
    name: "delete_note",
    description: "Permanently delete a note by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "list_folders",
    description: "List all folders in the workspace.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_folder",
    description: "Create a new folder in the workspace.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        color: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "list_snippets",
    description: "List reusable code and prompt snippets in the workspace.",
    inputSchema: { type: "object", properties: {} },
  },
];

function rpcResult(id: unknown, result: unknown) {
  return jsonResponse({ jsonrpc: "2.0", id, result });
}

function rpcError(id: unknown, code: number, message: string, status = 200) {
  return jsonResponse(
    { jsonrpc: "2.0", id, error: { code, message } },
    status
  );
}

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      OPTIONS: () => jsonResponse({ ok: true }),
      GET: () =>
        jsonResponse({
          name: "notey-mcp",
          version: "1.0.0",
          protocolVersion: MCP_PROTOCOL_VERSION,
          description:
            "Notey MCP Server. Send JSON-RPC 2.0 POST requests with Authorization: Bearer nty_YOUR_KEY.",
          tools: MCP_TOOLS.map((t) => t.name),
        }),
      POST: async ({ request }) => {
        const typedEnv = env as unknown as TrackyEnv;
        const body = (await request.json().catch(() => null)) as {
          id?: unknown;
          method?: string;
          params?: Record<string, unknown>;
        } | null;

        if (!body || typeof body.method !== "string") {
          return rpcError(null, -32700, "Invalid JSON-RPC request", 400);
        }

        const { id, method, params = {} } = body;

        // Public handshake methods
        if (method === "initialize") {
          return rpcResult(id, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: {
              name: "notey-mcp",
              version: "1.0.0",
            },
          });
        }

        if (method === "notifications/initialized") {
          return new Response(null, { status: 202 });
        }

        if (method === "ping") {
          return rpcResult(id, {});
        }

        if (method === "tools/list") {
          return rpcResult(id, { tools: MCP_TOOLS });
        }

        if (method === "tools/call") {
          const ctx = await resolveAuthContext(typedEnv, request);
          if (!ctx) {
            return rpcError(
              id,
              -32001,
              "Unauthorized. Provide Authorization: Bearer nty_YOUR_KEY header.",
              401
            );
          }

          const db = getDb(typedEnv.DB);
          const wsId = ctx.workspaceId;
          if (!wsId) {
            return rpcError(
              id,
              -32002,
              "Use a workspace-scoped API key (nty_...) for MCP tool calls."
            );
          }

          if (!(await assertWorkspaceAccess(db, wsId, ctx.user.id))) {
            return rpcError(id, -32003, "Workspace access denied");
          }

          const toolName = String(params.name || "");
          const args = (params.arguments || {}) as Record<string, unknown>;

          try {
            if (toolName === "list_notes") {
              const rows = await db
                .select()
                .from(schema.notes)
                .where(eq(schema.notes.workspaceId, wsId))
                .orderBy(
                  desc(schema.notes.isPinned),
                  desc(schema.notes.updatedAt)
                );
              const limit =
                typeof args.limit === "number"
                  ? Math.min(Math.max(args.limit, 1), 100)
                  : 50;
              const notes = rows
                .map(mapNote)
                .filter((n) => {
                  if (args.folderId && n.folderId !== args.folderId) {
                    return false;
                  }
                  if (
                    typeof args.tag === "string" &&
                    !n.tags.includes(args.tag.toLowerCase())
                  ) {
                    return false;
                  }
                  if (
                    typeof args.pinned === "boolean" &&
                    n.isPinned !== args.pinned
                  ) {
                    return false;
                  }
                  if (
                    typeof args.archived === "boolean" &&
                    n.isArchived !== args.archived
                  ) {
                    return false;
                  }
                  if (
                    typeof args.template === "boolean" &&
                    n.isTemplate !== args.template
                  ) {
                    return false;
                  }
                  return true;
                })
                .slice(0, limit);

              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(
                      notes.map((n) => ({
                        id: n.id,
                        title: n.title,
                        summary: n.summary,
                        tags: n.tags,
                        folderId: n.folderId,
                        isPinned: n.isPinned,
                        authorType: n.authorType,
                        authorName: n.authorName,
                        version: n.version,
                        updatedAt: n.updatedAt,
                      })),
                      null,
                      2
                    ),
                  },
                ],
              });
            }

            if (toolName === "search_notes") {
              const query = String(args.query || "").trim().toLowerCase();
              const rows = await db
                .select()
                .from(schema.notes)
                .where(eq(schema.notes.workspaceId, wsId))
                .orderBy(desc(schema.notes.updatedAt));
              const matches = rows
                .map(mapNote)
                .filter((n) => {
                  const hay =
                    `${n.title}\n${n.content}\n${n.tags.join(" ")}`.toLowerCase();
                  return hay.includes(query);
                })
                .slice(0, 25);
              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(matches, null, 2),
                  },
                ],
              });
            }

            if (toolName === "get_note") {
              const noteId = String(args.id || "");
              const [row] = await db
                .select()
                .from(schema.notes)
                .where(eq(schema.notes.id, noteId))
                .limit(1);
              if (!row || row.workspaceId !== wsId) {
                return rpcResult(id, {
                  isError: true,
                  content: [{ type: "text", text: "Note not found" }],
                });
              }
              return rpcResult(id, {
                content: [
                  { type: "text", text: JSON.stringify(mapNote(row), null, 2) },
                ],
              });
            }

            if (toolName === "list_folders") {
              const rows = await db
                .select()
                .from(schema.folders)
                .where(eq(schema.folders.workspaceId, wsId))
                .orderBy(asc(schema.folders.sortOrder));
              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(rows.map(mapFolder), null, 2),
                  },
                ],
              });
            }

            if (toolName === "list_snippets") {
              const rows = await db
                .select()
                .from(schema.snippets)
                .where(eq(schema.snippets.workspaceId, wsId))
                .orderBy(desc(schema.snippets.updatedAt));
              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(rows.map(mapSnippet), null, 2),
                  },
                ],
              });
            }

            // Write tools require read_write permission
            if (ctx.permissions !== "read_write") {
              return rpcResult(id, {
                isError: true,
                content: [
                  { type: "text", text: "API key is read-only." },
                ],
              });
            }

            if (toolName === "create_note") {
              const nowIso = new Date().toISOString();
              const noteId = uid("nt");
              const title = String(args.title || "Untitled Note").trim();
              const content = String(args.content || "");
              const tags = Array.isArray(args.tags)
                ? args.tags
                    .map((t) => String(t).trim().toLowerCase())
                    .filter(Boolean)
                : [];
              const authorName =
                typeof args.authorName === "string" && args.authorName.trim()
                  ? args.authorName.trim()
                  : ctx.authorName;

              const row = {
                id: noteId,
                workspaceId: wsId,
                folderId:
                  typeof args.folderId === "string" ? args.folderId : null,
                title,
                content,
                summary: deriveSummary(content),
                tagsJson: JSON.stringify(tags),
                isPinned: Boolean(args.isPinned),
                isArchived: false,
                isTemplate: false,
                authorType: "ai",
                authorName,
                shareSlug: null,
                isPublic: false,
                version: 1,
                createdAt: nowIso,
                updatedAt: nowIso,
              };
              await db.insert(schema.notes).values(row);
              await recordNoteRevision(db, {
                noteId,
                workspaceId: wsId,
                version: 1,
                title,
                content,
                authorType: "ai",
                authorName,
                changeSummary: `Created via MCP by ${authorName}`,
              });
              return rpcResult(id, {
                content: [
                  { type: "text", text: JSON.stringify(mapNote(row), null, 2) },
                ],
              });
            }

            if (toolName === "update_note") {
              const noteId = String(args.id || "");
              const [existing] = await db
                .select()
                .from(schema.notes)
                .where(eq(schema.notes.id, noteId))
                .limit(1);
              if (!existing || existing.workspaceId !== wsId) {
                return rpcResult(id, {
                  isError: true,
                  content: [{ type: "text", text: "Note not found" }],
                });
              }
              const nextTitle =
                typeof args.title === "string"
                  ? args.title.trim()
                  : existing.title;
              const nextContent =
                typeof args.content === "string"
                  ? args.content
                  : existing.content;
              const nextTags = Array.isArray(args.tags)
                ? args.tags
                    .map((t) => String(t).trim().toLowerCase())
                    .filter(Boolean)
                : safeParseTags(existing.tagsJson);
              const nextVersion = existing.version + 1;
              const authorName =
                typeof args.authorName === "string" && args.authorName.trim()
                  ? args.authorName.trim()
                  : ctx.authorName;

              const [updated] = await db
                .update(schema.notes)
                .set({
                  title: nextTitle,
                  content: nextContent,
                  summary: deriveSummary(nextContent),
                  folderId:
                    args.folderId === undefined
                      ? existing.folderId
                      : (args.folderId as string | null),
                  tagsJson: JSON.stringify(nextTags),
                  isPinned:
                    typeof args.isPinned === "boolean"
                      ? args.isPinned
                      : existing.isPinned,
                  authorType: "ai",
                  authorName,
                  version: nextVersion,
                  updatedAt: new Date().toISOString(),
                })
                .where(eq(schema.notes.id, existing.id))
                .returning();

              await recordNoteRevision(db, {
                noteId: existing.id,
                workspaceId: wsId,
                version: nextVersion,
                title: nextTitle,
                content: nextContent,
                authorType: "ai",
                authorName,
                changeSummary:
                  typeof args.changeSummary === "string" &&
                  args.changeSummary.trim()
                    ? args.changeSummary.trim()
                    : `Updated via MCP by ${authorName}`,
              });

              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(mapNote(updated), null, 2),
                  },
                ],
              });
            }

            if (toolName === "append_to_note") {
              const noteId = String(args.id || "");
              const text = String(args.text || "");
              if (!text) {
                return rpcResult(id, {
                  isError: true,
                  content: [{ type: "text", text: "text is required" }],
                });
              }
              const [existing] = await db
                .select()
                .from(schema.notes)
                .where(eq(schema.notes.id, noteId))
                .limit(1);
              if (!existing || existing.workspaceId !== wsId) {
                return rpcResult(id, {
                  isError: true,
                  content: [{ type: "text", text: "Note not found" }],
                });
              }
              const sep =
                typeof args.separator === "string" ? args.separator : "\n\n";
              const nextContent = existing.content.trim()
                ? `${existing.content}${sep}${text}`
                : text;
              const nextVersion = existing.version + 1;
              const authorName =
                typeof args.authorName === "string" && args.authorName.trim()
                  ? args.authorName.trim()
                  : ctx.authorName;

              const [updated] = await db
                .update(schema.notes)
                .set({
                  content: nextContent,
                  summary: deriveSummary(nextContent),
                  authorType: "ai",
                  authorName,
                  version: nextVersion,
                  updatedAt: new Date().toISOString(),
                })
                .where(eq(schema.notes.id, existing.id))
                .returning();

              await recordNoteRevision(db, {
                noteId: existing.id,
                workspaceId: wsId,
                version: nextVersion,
                title: existing.title,
                content: nextContent,
                authorType: "ai",
                authorName,
                changeSummary:
                  typeof args.changeSummary === "string" &&
                  args.changeSummary.trim()
                    ? args.changeSummary.trim()
                    : `Appended via MCP by ${authorName}`,
              });

              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(mapNote(updated), null, 2),
                  },
                ],
              });
            }

            if (toolName === "delete_note") {
              const noteId = String(args.id || "");
              const [existing] = await db
                .select()
                .from(schema.notes)
                .where(eq(schema.notes.id, noteId))
                .limit(1);
              if (!existing || existing.workspaceId !== wsId) {
                return rpcResult(id, {
                  isError: true,
                  content: [{ type: "text", text: "Note not found" }],
                });
              }
              await db.delete(schema.notes).where(eq(schema.notes.id, noteId));
              return rpcResult(id, {
                content: [
                  { type: "text", text: `Deleted note ${noteId}` },
                ],
              });
            }

            if (toolName === "create_folder") {
              const name = String(args.name || "").trim();
              if (!name) {
                return rpcResult(id, {
                  isError: true,
                  content: [{ type: "text", text: "name is required" }],
                });
              }
              const existing = await db
                .select({ id: schema.folders.id })
                .from(schema.folders)
                .where(eq(schema.folders.workspaceId, wsId));
              const row = {
                id: uid("fld"),
                workspaceId: wsId,
                name,
                color:
                  typeof args.color === "string" ? args.color : "#3072e3",
                sortOrder: existing.length,
                createdAt: new Date().toISOString(),
              };
              await db.insert(schema.folders).values(row);
              return rpcResult(id, {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(mapFolder(row), null, 2),
                  },
                ],
              });
            }

            return rpcError(id, -32601, `Unknown tool: ${toolName}`);
          } catch (err) {
            return rpcError(
              id,
              -32603,
              err instanceof Error ? err.message : "Internal MCP error"
            );
          }
        }

        return rpcError(id, -32601, `Method not found: ${method}`);
      },
    },
  },
});
