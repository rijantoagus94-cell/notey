import {
  Check,
  Code2,
  Copy,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { SnippetDTO } from "@/lib/types";

interface SnippetsPanelProps {
  onClose: () => void;
  onInsert?: (snippet: SnippetDTO) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  snippets: SnippetDTO[];
  workspaceId: string;
}

export function SnippetsPanel({
  onClose,
  onInsert,
  onRefresh,
  onToast,
  snippets,
  workspaceId,
}: SnippetsPanelProps) {
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("markdown");
  const [content, setContent] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [creating, setCreating] = useState(false);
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

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/snippets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          title: title.trim(),
          language,
          content,
          tags: tagsText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      if (res.ok) {
        setTitle("");
        setContent("");
        setTagsText("");
        await onRefresh();
        onToast("Snippet saved");
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/snippets?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onRefresh();
      onToast("Snippet deleted");
    }
  };

  const handleCopy = async (s: SnippetDTO) => {
    await navigator.clipboard.writeText(s.content).catch(() => null);
    setCopiedId(s.id);
    onToast("Snippet copied");
    setTimeout(() => setCopiedId(null), 1500);
  };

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
        aria-labelledby="snippets-dialog-title"
        className="tracky-modal-in tracky-scroll max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-float)]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-solid)]">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="snippets-dialog-title"
                className="text-base font-semibold text-[var(--text)]"
              >
                Snippets and prompts
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Reusable code blocks and AI prompts ready to insert into any
                note.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close snippets panel"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* New snippet form */}
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4"
          >
            <div className="grid gap-2.5 sm:grid-cols-[1fr_140px]">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Daily summary prompt"
                className="tracky-input"
                required
              />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Snippet language"
                className="tracky-input"
              >
                <option value="markdown">Markdown</option>
                <option value="prompt">AI Prompt</option>
                <option value="bash">Bash</option>
                <option value="typescript">TypeScript</option>
                <option value="json">JSON</option>
                <option value="python">Python</option>
              </select>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Summarize this note into key decisions and next steps."
              rows={3}
              className="tracky-input font-mono text-xs"
              required
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="prompt, summary"
                className="tracky-input sm:max-w-xs"
              />
              <button
                type="submit"
                disabled={creating}
                className="tracky-gradient-btn inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                Save snippet
              </button>
            </div>
          </form>

          {/* List */}
          <div className="space-y-3">
            {snippets.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No snippets yet. Add a code block or prompt above to insert it
                into any note.
              </p>
            ) : (
              snippets.map((s) => (
                <div
                  key={s.id}
                  className="tracky-card rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-[var(--text)]">
                          {s.title}
                        </h3>
                        <span className="rounded-md bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--text-muted)]">
                          {s.language}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onInsert && (
                        <button
                          type="button"
                          onClick={() => onInsert(s)}
                          className="rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--brand-solid)] hover:opacity-90"
                        >
                          Insert
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(s)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                        aria-label={`Copy ${s.title}`}
                      >
                        {copiedId === s.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s.id)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                        aria-label={`Delete ${s.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <pre className="tracky-scroll max-h-36 overflow-auto rounded-lg bg-[var(--surface-subtle)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    <code>{s.content}</code>
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
