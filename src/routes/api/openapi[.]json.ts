import { createFileRoute } from "@tanstack/react-router";
import { jsonResponse } from "@/lib/workspace-data";

export const Route = createFileRoute("/api/openapi.json")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const origin = new URL(request.url).origin;
        return jsonResponse({
          openapi: "3.1.0",
          info: {
            title: "Notey Human & AI Notepad API",
            version: "1.0.0",
            description:
              "REST API for reading, searching, creating, updating, and appending Markdown notes with Human/AI version attribution.",
          },
          servers: [{ url: origin }],
          components: {
            securitySchemes: {
              bearerAuth: {
                type: "http",
                scheme: "bearer",
                description: "Workspace-scoped API key prefixed with nty_",
              },
            },
          },
          security: [{ bearerAuth: [] }],
          paths: {
            "/api/notes": {
              get: {
                summary: "List or search notes",
                parameters: [
                  { name: "q", in: "query", schema: { type: "string" } },
                  { name: "folderId", in: "query", schema: { type: "string" } },
                  { name: "tag", in: "query", schema: { type: "string" } },
                  { name: "pinned", in: "query", schema: { type: "boolean" } },
                  { name: "archived", in: "query", schema: { type: "boolean" } },
                  { name: "template", in: "query", schema: { type: "boolean" } },
                ],
                responses: { "200": { description: "List of matching notes" } },
              },
              post: {
                summary: "Create a note",
                requestBody: {
                  required: true,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        properties: {
                          title: { type: "string" },
                          content: { type: "string" },
                          folderId: { type: "string" },
                          tags: { type: "array", items: { type: "string" } },
                          isPinned: { type: "boolean" },
                        },
                      },
                    },
                  },
                },
                responses: { "201": { description: "Created note" } },
              },
            },
            "/api/notes/{id}": {
              get: {
                summary: "Get a note (JSON or ?format=md)",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                  { name: "format", in: "query", schema: { type: "string", enum: ["json", "md"] } },
                ],
                responses: { "200": { description: "Note details" } },
              },
              patch: {
                summary: "Update a note and record a revision",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                ],
                responses: { "200": { description: "Updated note" } },
              },
              delete: {
                summary: "Delete a note",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                ],
                responses: { "200": { description: "Deleted" } },
              },
            },
            "/api/notes/{id}/append": {
              post: {
                summary: "Append Markdown text to a note",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                ],
                requestBody: {
                  required: true,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        required: ["text"],
                        properties: {
                          text: { type: "string" },
                          separator: { type: "string" },
                          changeSummary: { type: "string" },
                        },
                      },
                    },
                  },
                },
                responses: { "200": { description: "Updated note" } },
              },
            },
            "/api/notes/{id}/raw": {
              get: {
                summary: "Get raw text/markdown for a note or public share slug",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                ],
                responses: { "200": { description: "Raw markdown" } },
              },
            },
            "/api/notes/{id}/revisions": {
              get: {
                summary: "List version history revisions",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                ],
                responses: { "200": { description: "Revision history" } },
              },
              post: {
                summary: "Restore a revision by revisionId",
                parameters: [
                  { name: "id", in: "path", required: true, schema: { type: "string" } },
                ],
                responses: { "200": { description: "Restored note" } },
              },
            },
            "/api/folders": {
              get: { summary: "List folders", responses: { "200": { description: "Folders" } } },
              post: { summary: "Create folder", responses: { "201": { description: "Created folder" } } },
            },
            "/api/snippets": {
              get: { summary: "List code & prompt snippets", responses: { "200": { description: "Snippets" } } },
              post: { summary: "Create snippet", responses: { "201": { description: "Created snippet" } } },
            },
            "/api/mcp": {
              post: {
                summary: "MCP JSON-RPC 2.0 endpoint",
                responses: { "200": { description: "JSON-RPC response" } },
              },
            },
          },
        });
      },
    },
  },
});
