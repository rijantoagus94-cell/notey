import { Bot, History, Loader2, RotateCcw, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { NoteDTO, NoteRevisionDTO } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface HistoryDrawerProps {
  noteId: string;
  onClose: () => void;
  onRestored: (note: NoteDTO) => void;
  onToast: (msg: string) => void;
}

export function HistoryDrawer({
  noteId,
  onClose,
  onRestored,
  onToast,
}: HistoryDrawerProps) {
  const [revisions, setRevisions] = useState<NoteRevisionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/notes/${encodeURIComponent(noteId)}/revisions`)
      .then((res) => res.json())
      .then((data: unknown) => {
        if (!active) {
          return;
        }
        const list = ((data as { revisions?: NoteRevisionDTO[] }).revisions ||
          []) as NoteRevisionDTO[];
        setRevisions(list);
        if (list.length > 0) {
          setSelectedId(list[0].id);
        }
      })
      .catch(() => {
        if (active) {
          onToast("Unable to load version history. Close and try again.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [noteId, onToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const selected = revisions.find((r) => r.id === selectedId) ?? revisions[0];

  const handleRestore = async (revisionId: string) => {
    setRestoring(true);
    try {
      const res = await fetch(
        `/api/notes/${encodeURIComponent(noteId)}/revisions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revisionId }),
        }
      );
      if (!res.ok) {
        onToast("Unable to restore this version. Try again.");
        return;
      }
      const data = (await res.json()) as { note: NoteDTO };
      onRestored(data.note);
      onToast("Version restored");
      onClose();
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="notey-backdrop-in fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-dialog-title"
        className="tracky-panel-in flex h-full w-full max-w-xl flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-float)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--brand-solid)]" />
            <h2
              id="history-dialog-title"
              className="text-base font-semibold text-[var(--text)]"
            >
              Version history
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
          </div>
        ) : revisions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 p-6 text-center">
            <p className="text-sm font-medium text-[var(--text)]">
              No versions saved yet
            </p>
            <p className="max-w-xs text-xs text-[var(--text-muted)]">
              Save a snapshot in the editor, or edit via API or MCP, to record
              history.
            </p>
          </div>
        ) : (
          <div className="grid flex-1 overflow-hidden sm:grid-cols-[200px_1fr]">
            {/* List */}
            <div className="tracky-scroll overflow-y-auto border-b border-[var(--border)] sm:border-b-0 sm:border-r">
              {revisions.map((rev) => {
                const isActive = rev.id === selected?.id;
                return (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => setSelectedId(rev.id)}
                    className={`w-full border-b border-[var(--border)] px-3.5 py-3 text-left transition ${
                      isActive
                        ? "bg-[var(--brand-soft)]"
                        : "hover:bg-[var(--surface-hover)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-semibold text-[var(--text)]">
                        v{rev.version}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          rev.authorType === "ai"
                            ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                            : "bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {rev.authorType === "ai" ? (
                          <Bot className="h-2.5 w-2.5" />
                        ) : (
                          <User className="h-2.5 w-2.5" />
                        )}
                        {rev.authorType === "ai" ? "AI" : "Human"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
                      {rev.changeSummary}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {rev.authorName} · {formatRelativeTime(rev.createdAt)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Preview */}
            {selected && (
              <div className="flex flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text)]">
                      {selected.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      v{selected.version} by {selected.authorName}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => handleRestore(selected.id)}
                    className="tracky-gradient-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </button>
                </div>
                <pre className="tracky-scroll flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">
                  {selected.content}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
