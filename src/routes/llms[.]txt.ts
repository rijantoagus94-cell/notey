import { createFileRoute } from "@tanstack/react-router";
import { textResponse } from "@/lib/workspace-data";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const origin = new URL(request.url).origin;
        const content = `# Notey — Versatile Human & AI Notepad

> A calm Markdown notepad designed for seamless collaboration between humans and AI agents.
> Base URL: ${origin}

## Authentication
Generate a scoped API key inside the app (**AI & API** tab). Pass it as:
\`Authorization: Bearer nty_YOUR_API_KEY\`

Optional attribution headers:
- \`X-Author-Type: ai\` (defaults to \`ai\` for API keys)
- \`X-Author-Name: Claude / GPT / MyAgent\`

## MCP Server (Recommended for AI Agents)
- Endpoint: \`${origin}/api/mcp\` (JSON-RPC 2.0 over HTTP POST)
- Protocol version: \`2025-03-26\`
- Available tools:
  - \`list_notes\` — List & filter notes (folderId, tag, pinned, archived, template)
  - \`search_notes\` — Full-text search across titles, content, and tags
  - \`get_note\` — Fetch a single note by ID
  - \`create_note\` — Create a new Markdown note (creates v1 revision)
  - \`update_note\` — Update title, content, tags, folder, or pin state
  - \`append_to_note\` — Safely append Markdown text to the end of a note
  - \`delete_note\` — Delete a note by ID
  - \`list_folders\` / \`create_folder\` — Manage workspace folders
  - \`list_snippets\` — Access reusable code & prompt snippets

## REST API
- OpenAPI 3.1 Spec: \`${origin}/api/openapi.json\`
- \`GET /api/notes?q=&folderId=&tag=&pinned=&archived=&template=\`
- \`POST /api/notes\` — \`{ title, content, folderId?, tags?, isPinned? }\`
- \`GET /api/notes/{id}\` (add \`?format=md\` for raw Markdown)
- \`PATCH /api/notes/{id}\` — Update note (records new revision)
- \`DELETE /api/notes/{id}\`
- \`POST /api/notes/{id}/append\` — \`{ text, separator?, changeSummary? }\`
- \`GET /api/notes/{id}/raw\` — Raw \`text/markdown\` (works with note ID or public share slug)
- \`GET /api/notes/{id}/revisions\` — Full version history with Human vs AI attribution
- \`POST /api/notes/{id}/revisions\` — \`{ revisionId }\` to restore an earlier version
- \`GET /api/folders\`, \`POST /api/folders\`, \`PATCH /api/folders\`, \`DELETE /api/folders?id=\`
- \`GET /api/snippets\`, \`POST /api/snippets\`, \`PATCH /api/snippets\`, \`DELETE /api/snippets?id=\`
`;
        return textResponse(content, "text/plain; charset=utf-8");
      },
    },
  },
});
