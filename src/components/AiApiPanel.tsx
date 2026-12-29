import {
  Bot,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { ApiKeyDTO, ApiKeyPermission } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface AiApiPanelProps {
  apiKeys: ApiKeyDTO[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  workspaceId: string;
}

export function AiApiPanel({
  apiKeys,
  onClose,
  onRefresh,
  onToast,
  workspaceId,
}: AiApiPanelProps) {
  const [name, setName] = useState("");
  const [permissions, setPermissions] =
    useState<ApiKeyPermission>("read_write");
  const [creating, setCreating] = useState(false);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://notey.exohastport.workers.dev";

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => null);
    setCopiedId(id);
    onToast("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          name: name.trim(),
          permissions,
        }),
      });
      if (!res.ok) {
        onToast("Unable to create API key. Check the name and try again.");
        return;
      }
      const data = (await res.json()) as { secretKey: string };
      setNewSecret(data.secretKey);
      setName("");
      await onRefresh();
      onToast("API key created. Copy it before closing.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch(`/api/api-keys?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onRefresh();
      onToast("API key revoked");
    }
  };

  const sampleKey = newSecret || "nty_YOUR_API_KEY";

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        notey: {
          url: `${origin}/api/mcp`,
          headers: {
            Authorization: `Bearer ${sampleKey}`,
          },
        },
      },
    },
    null,
    2
  );

  const curlSnippet = `# List notes
curl -H "Authorization: Bearer ${sampleKey}" \\
  "${origin}/api/notes"

# Append to a note as an AI agent
curl -X POST "${origin}/api/notes/NOTE_ID/append" \\
  -H "Authorization: Bearer ${sampleKey}" \\
  -H "Content-Type: application/json" \\
  -H "X-Author-Name: Claude" \\
  -d '{"text":"- [ ] Added by AI assistant"}'`;

  return (
    <div
      className="notey-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-api-dialog-title"
        className="tracky-modal-in tracky-scroll max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-float)]"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-solid)]">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="ai-api-dialog-title"
                className="text-base font-semibold text-[var(--text)]"
              >
                AI and API settings
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Connect MCP clients, AI agents, or scripts to this workspace.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI and API settings"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-5">
          {/* Discovery links */}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/llms.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              /llms.txt
            </a>
            <a
              href="/api/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              OpenAPI 3.1 JSON
            </a>
            <a
              href="/api/mcp"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
            >
              <Bot className="h-3.5 w-3.5" />
              MCP endpoint info
            </a>
          </div>

          {/* Create API key */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
              <KeyRound className="h-4 w-4 text-[var(--brand-solid)]" />
              API keys
            </div>

            <form
              onSubmit={handleCreate}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Claude Desktop"
                className="tracky-input flex-1"
                required
              />
              <select
                value={permissions}
                onChange={(e) =>
                  setPermissions(e.target.value as ApiKeyPermission)
                }
                aria-label="API key permissions"
                className="tracky-input sm:w-36"
              >
                <option value="read_write">Read and write</option>
                <option value="read">Read only</option>
              </select>
              <button
                type="submit"
                disabled={creating}
                className="tracky-gradient-btn inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Create key
              </button>
            </form>

            {newSecret && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  Copy this API key now. It will not be shown again.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 overflow-x-auto rounded-lg bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text)]">
                    {newSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText("secret", newSecret)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-hover)]"
                  >
                    {copiedId === "secret" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>
            )}

            {apiKeys.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-muted)]">
                No API keys yet. Create one above to connect an AI agent.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {apiKeys.map((k) => (
                  <div
                    key={k.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text)]">
                          {k.name}
                        </span>
                        <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium uppercase text-[var(--text-muted)]">
                          {k.permissions === "read" ? "Read" : "Read/Write"}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">
                        {k.keyPrefix}••••••{" "}
                        {k.lastUsedAt
                          ? `· Used ${formatRelativeTime(k.lastUsedAt)}`
                          : "· Never used"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevoke(k.id)}
                      aria-label={`Revoke ${k.name}`}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* MCP config snippet */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                MCP Server Config
              </h3>
              <button
                type="button"
                onClick={() => copyText("mcp", mcpSnippet)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                {copiedId === "mcp" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy JSON
              </button>
            </div>
            <pre className="tracky-scroll overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--text)]">
              <code>{mcpSnippet}</code>
            </pre>
          </section>

          {/* REST curl snippet */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                REST API Quickstart (curl)
              </h3>
              <button
                type="button"
                onClick={() => copyText("curl", curlSnippet)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                {copiedId === "curl" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy curl
              </button>
            </div>
            <pre className="tracky-scroll overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-xs text-[var(--text)]">
              <code>{curlSnippet}</code>
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
