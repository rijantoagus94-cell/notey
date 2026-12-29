import { createFileRoute } from "@tanstack/react-router";
import {
  Bot,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { MarkdownPreview } from "@/components/MarkdownPreview";
import type { NoteDTO } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

export const Route = createFileRoute("/s/$slug")({
  component: SharedNotePage,
});

function SharedNotePage() {
  const { slug } = Route.useParams();
  const [note, setNote] = useState<NoteDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/share/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(
            "This note is unavailable. It may have been deleted or set to private."
          );
        }
        const data = (await res.json()) as { note: NoteDTO };
        setNote(data.note);
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load this note. Check your connection and try again."
        );
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handleCopy = async () => {
    if (!note) {
      return;
    }
    await navigator.clipboard
      .writeText(`# ${note.title}\n\n${note.content}`)
      .catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!note) {
      return;
    }
    const blob = new Blob([`# ${note.title}\n\n${note.content}`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "note"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-shell)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-shell)] px-4 text-center">
        <FileText className="h-10 w-10 text-[var(--text-muted)]" />
        <h1 className="text-lg font-semibold text-[var(--text)]">
          Note unavailable
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          {error || "This link may have been disabled by its owner."}
        </p>
        <a
          href="/"
          className="tracky-gradient-btn mt-2 rounded-lg px-4 py-2 text-xs font-medium"
        >
          Go to Notey
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-shell)] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)]"
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
              style={{ background: "var(--brand-gradient)" }}
            >
              <FileText className="h-3.5 w-3.5" />
            </span>
            Notey
          </a>
          <div className="flex items-center gap-2">
            <a
              href={`/api/notes/${encodeURIComponent(slug)}/raw`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              Raw .md
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </header>

        <article className="tracky-card rounded-2xl p-6 sm:p-10 space-y-5">
          <div className="space-y-2 border-b border-[var(--border)] pb-4">
            <h1 className="font-display text-balance text-2xl font-semibold leading-[1.2] tracking-[-0.02em] text-[var(--text)] sm:text-[2.1rem]">
              {note.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  note.authorType === "ai"
                    ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                    : "bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                }`}
              >
                {note.authorType === "ai" ? (
                  <Bot className="h-3 w-3" />
                ) : (
                  <User className="h-3 w-3" />
                )}
                {note.authorName}
              </span>
              <span>v{note.version}</span>
              <span>· Updated {formatRelativeTime(note.updatedAt)}</span>
              {note.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          <MarkdownPreview content={note.content} />
        </article>
      </div>
    </div>
  );
}
