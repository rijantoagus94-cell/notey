# Notey Glossary

Shared domain vocabulary for **Notey**, a versatile Markdown notepad built for seamless collaboration between humans and AI agents (forked from Tracky).

## Core Concepts

### Workspace
A top-level container owned by a User. Every Folder, Note, Note Revision, Snippet, and API Key belongs to exactly one Workspace.

### Folder
A lightweight organizational group for Notes with a display name, accent color, and sort order. Notes may belong to one Folder or remain **Unfiled** (`folderId: null`).

### Note
A Markdown document with title, body content, derived summary, tags, pin/archive/template flags, author attribution (`human` | `ai`), optional public share slug, and incremental version number. Supports interactive `- [ ]` checklists and fenced code blocks.

### Note Revision
An immutable snapshot of a Note's title and content saved whenever a note is created, manually snapshotted, updated via API/MCP, or restored. Each revision records `authorType` (`human` | `ai`), `authorName`, `changeSummary`, and timestamp.

### Snippet
A reusable block of code, Markdown, or AI prompt saved in a Workspace and insertable directly into any Note with one click.

### Template
A Note marked with `isTemplate: true` that serves as a reusable blueprint (for example: Meeting Notes, Feature Spec). Clicking **Use Template** clones it into a new regular Note.

### Share Link
An optional public read-only URL (`/s/<slug>`) and raw Markdown endpoint (`/api/notes/<slug>/raw`) generated when a Note has `isPublic: true`.

### API Key
A workspace-scoped Bearer token prefixed with `nty_` used by AI agents, scripts, and MCP clients. Only the SHA-256 hash (`keyHash`) and display prefix (`keyPrefix`) are stored in D1. Permissions are `read` or `read_write`.

## AI Integration Interfaces

- **MCP Server**: `POST /api/mcp` (JSON-RPC 2.0, protocol `2025-03-26`) exposing tools for listing, searching, reading, creating, updating, appending, and deleting notes, plus folders and snippets.
- **REST API**: `/api/notes`, `/api/notes/{id}`, `/api/notes/{id}/append`, `/api/notes/{id}/raw`, `/api/notes/{id}/revisions`, `/api/folders`, `/api/snippets`.
- **Discovery**: `/llms.txt` and `/api/openapi.json`.
