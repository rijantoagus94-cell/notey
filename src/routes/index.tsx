import { createFileRoute } from "@tanstack/react-router";
import {
  Archive,
  Bot,
  Check,
  CheckSquare,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  Hash,
  Heading2,
  History,
  LayoutTemplate,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Pin,
  Plus,
  Quote,
  Save,
  Search,
  Share2,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AiApiPanel } from "@/components/AiApiPanel";
import { AuthScreen } from "@/components/AuthScreen";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { MarkdownPreview } from "@/components/MarkdownPreview";
import { SnippetsPanel } from "@/components/SnippetsPanel";
import { authClient } from "@/lib/auth-client";
import type { NoteDTO, SnippetDTO, WorkspaceSnapshot } from "@/lib/types";
import {
  countChecklist,
  deriveSummary,
  formatRelativeTime,
  wordCount,
} from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: NoteyApp,
});

type ViewFilter = "all" | "pinned" | "templates" | "archived";
type EditorMode = "edit" | "split" | "preview";

function NoteyApp() {
  const [data, setData] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(
    null
  );

  // Navigation filters
  const [viewFilter, setViewFilter] = useState<ViewFilter>("all");
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  // Editor state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftTags, setDraftTags] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [editorMode, setEditorMode] = useState<EditorMode>("split");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // UI chrome
  const [darkMode, setDarkMode] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showSnippetsModal, setShowSnippetsModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [addingFolder, setAddingFolder] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("notey-theme");
    if (saved === "dark") {
      setDarkMode(true);
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    if (next) {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("notey-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("notey-theme", "light");
    }
  };

  const loadWorkspace = useCallback(async (wsId?: string | null) => {
    try {
      const url = wsId
        ? `/api/workspace?workspaceId=${encodeURIComponent(wsId)}`
        : "/api/workspace";
      const res = await fetch(url);
      if (res.status === 401) {
        setData(null);
        return;
      }
      if (!res.ok) {
        return;
      }
      const snapshot = (await res.json()) as WorkspaceSnapshot;
      setData(snapshot);
      setActiveWorkspaceId(snapshot.workspace.id);
      setSelectedNoteId((prev) => {
        if (prev && snapshot.notes.some((n) => n.id === prev)) {
          return prev;
        }
        const firstActive = snapshot.notes.find(
          (n) => !n.isArchived && !n.isTemplate
        );
        return firstActive?.id ?? snapshot.notes[0]?.id ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const activeNote = useMemo(() => {
    if (!data || !selectedNoteId) {
      return null;
    }
    return data.notes.find((n) => n.id === selectedNoteId) ?? null;
  }, [data, selectedNoteId]);

  // Sync draft editor fields when switching notes
  useEffect(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (activeNote) {
      setDraftTitle(activeNote.title);
      setDraftContent(activeNote.content);
      setDraftTags(activeNote.tags.join(", "));
      setSaveState("idle");
    } else {
      setDraftTitle("");
      setDraftContent("");
      setDraftTags("");
    }
  }, [activeNote?.id]);

  // Compute all unique tags
  const allTags = useMemo(() => {
    if (!data) {
      return [];
    }
    const counts = new Map<string, number>();
    for (const note of data.notes) {
      if (note.isArchived) {
        continue;
      }
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [data]);

  // Filter notes
  const filteredNotes = useMemo(() => {
    if (!data) {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return data.notes
      .filter((note) => {
        if (viewFilter === "archived") {
          if (!note.isArchived) {
            return false;
          }
        } else if (viewFilter === "templates") {
          if (!note.isTemplate || note.isArchived) {
            return false;
          }
        } else if (viewFilter === "pinned") {
          if (!note.isPinned || note.isArchived) {
            return false;
          }
        } else if (note.isArchived) {
          return false;
        }

        if (selectedFolderId && note.folderId !== selectedFolderId) {
          return false;
        }
        if (selectedTag && !note.tags.includes(selectedTag)) {
          return false;
        }
        if (q) {
          const hay =
            `${note.title}\n${note.content}\n${note.tags.join(" ")}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) {
          return a.isPinned ? -1 : 1;
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data, viewFilter, selectedFolderId, selectedTag, searchQuery]);

  const patchNoteState = useCallback((updated: NoteDTO) => {
    setData((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        notes: prev.notes.map((n) => (n.id === updated.id ? updated : n)),
      };
    });
  }, []);

  const persistNote = useCallback(
    async (
      noteId: string,
      updates: {
        changeSummary?: string;
        content?: string;
        folderId?: string | null;
        isArchived?: boolean;
        isPinned?: boolean;
        isPublic?: boolean;
        isTemplate?: boolean;
        saveRevision?: boolean;
        tags?: string[];
        title?: string;
      }
    ) => {
      setSaveState("saving");
      try {
        const res = await fetch("/api/notes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: noteId, ...updates }),
        });
        if (!res.ok) {
          showToast("Unable to save note. Check your connection and try again.");
          setSaveState("idle");
          return null;
        }
        const json = (await res.json()) as { note: NoteDTO };
        patchNoteState(json.note);
        setSaveState("saved");
        return json.note;
      } catch {
        setSaveState("idle");
        return null;
      }
    },
    [patchNoteState, showToast]
  );

  const scheduleAutoSave = useCallback(
    (noteId: string, title: string, content: string, tagsStr: string) => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      setSaveState("saving");
      saveTimerRef.current = setTimeout(() => {
        const tags = tagsStr
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        void persistNote(noteId, {
          title: title.trim() || "Untitled note",
          content,
          tags,
        });
      }, 600);
    },
    [persistNote]
  );

  const handleCreateNote = async (fromTemplate?: NoteDTO) => {
    if (!data) {
      return;
    }
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: data.workspace.id,
        folderId: selectedFolderId,
        title: fromTemplate
          ? fromTemplate.title.replace(/^Template:\s*/i, "")
          : "Untitled note",
        content: fromTemplate ? fromTemplate.content : "",
        tags: fromTemplate
          ? fromTemplate.tags.filter((t) => t !== "template")
          : selectedTag
            ? [selectedTag]
            : [],
        isTemplate: false,
      }),
    });
    if (!res.ok) {
      showToast("Unable to create note. Try again.");
      return;
    }
    const json = (await res.json()) as { note: NoteDTO };
    setData((prev) =>
      prev ? { ...prev, notes: [json.note, ...prev.notes] } : prev
    );
    setViewFilter("all");
    setSelectedNoteId(json.note.id);
    if (editorMode === "preview") {
      setEditorMode("split");
    }
    showToast(fromTemplate ? "Note created from template" : "Note created");
  };

  const handleDeleteNote = async (noteId: string) => {
    const res = await fetch(`/api/notes?id=${encodeURIComponent(noteId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      showToast("Unable to delete note. Try again.");
      return;
    }
    setData((prev) => {
      if (!prev) {
        return prev;
      }
      const nextNotes = prev.notes.filter((n) => n.id !== noteId);
      if (selectedNoteId === noteId) {
        setSelectedNoteId(nextNotes[0]?.id ?? null);
      }
      return { ...prev, notes: nextNotes };
    });
    showToast("Note deleted");
  };

  const handleCreateFolder = async () => {
    if (!data || !newFolderName.trim()) {
      return;
    }
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: data.workspace.id,
        name: newFolderName.trim(),
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        folder: WorkspaceSnapshot["folders"][number];
      };
      setData((prev) =>
        prev ? { ...prev, folders: [...prev.folders, json.folder] } : prev
      );
      setNewFolderName("");
      setAddingFolder(false);
      showToast("Folder created");
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    const res = await fetch(
      `/api/folders?id=${encodeURIComponent(folderId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      if (selectedFolderId === folderId) {
        setSelectedFolderId(null);
      }
      await loadWorkspace(activeWorkspaceId);
      showToast("Folder deleted");
    }
  };

  const handleToggleChecklist = (lineIndex: number) => {
    if (!activeNote) {
      return;
    }
    const lines = draftContent.split("\n");
    const line = lines[lineIndex];
    if (!line) {
      return;
    }
    if (/^(\s*[-*]\s+)\[ \]/.test(line)) {
      lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[ \]/, "$1[x]");
    } else if (/^(\s*[-*]\s+)\[[xX]\]/.test(line)) {
      lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[[xX]\]/, "$1[ ]");
    } else {
      return;
    }
    const next = lines.join("\n");
    setDraftContent(next);
    scheduleAutoSave(activeNote.id, draftTitle, next, draftTags);
  };

  const insertMarkdown = (snippet: string) => {
    if (!activeNote) {
      return;
    }
    const el = textareaRef.current;
    if (!el) {
      const next = draftContent ? `${draftContent}\n${snippet}` : snippet;
      setDraftContent(next);
      scheduleAutoSave(activeNote.id, draftTitle, next, draftTags);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next =
      draftContent.slice(0, start) + snippet + draftContent.slice(end);
    setDraftContent(next);
    scheduleAutoSave(activeNote.id, draftTitle, next, draftTags);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  };

  const handleInsertSnippet = (snippet: SnippetDTO) => {
    const formatted =
      snippet.language === "markdown" || snippet.language === "prompt"
        ? `\n${snippet.content}\n`
        : `\n\`\`\`${snippet.language}\n${snippet.content}\n\`\`\`\n`;
    insertMarkdown(formatted);
    setShowSnippetsModal(false);
    showToast(`Inserted "${snippet.title}"`);
  };

  const handleToggleShare = async () => {
    if (!activeNote) {
      return;
    }
    const nextPublic = !activeNote.isPublic;
    const updated = await persistNote(activeNote.id, { isPublic: nextPublic });
    if (updated?.isPublic && updated.shareSlug) {
      const url = `${window.location.origin}/s/${updated.shareSlug}`;
      await navigator.clipboard.writeText(url).catch(() => null);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
      showToast("Public link enabled and copied");
    } else if (updated) {
      showToast("Public link disabled");
    }
  };

  const handleDownloadMd = () => {
    if (!activeNote) {
      return;
    }
    const blob = new Blob([`# ${draftTitle}\n\n${draftContent}`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draftTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "note"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    setData(null);
    setSelectedNoteId(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-shell)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  if (!data) {
    return <AuthScreen onAuthenticated={() => void loadWorkspace()} />;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
            style={{ background: "var(--brand-gradient)" }}
          >
            <FileText className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-[var(--text)]">
                Notey
              </span>
              <span className="rounded-full bg-[var(--brand-soft)] px-1.5 py-0.2 text-[9px] font-semibold uppercase text-[var(--brand-solid)]">
                AI
              </span>
            </div>
            <p className="truncate text-[11px] text-[var(--text-muted)] max-w-[130px]">
              {data.workspace.name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable nav */}
      <div className="tracky-scroll flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {/* Views */}
        <div className="space-y-0.5">
          {[
            {
              id: "all" as const,
              label: "All Notes",
              icon: FileText,
              count: data.notes.filter((n) => !n.isArchived).length,
            },
            {
              id: "pinned" as const,
              label: "Pinned",
              icon: Pin,
              count: data.notes.filter((n) => n.isPinned && !n.isArchived)
                .length,
            },
            {
              id: "templates" as const,
              label: "Templates",
              icon: LayoutTemplate,
              count: data.notes.filter((n) => n.isTemplate && !n.isArchived)
                .length,
            },
            {
              id: "archived" as const,
              label: "Archive",
              icon: Archive,
              count: data.notes.filter((n) => n.isArchived).length,
            },
          ].map((item) => {
            const active =
              viewFilter === item.id && !selectedFolderId && !selectedTag;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setViewFilter(item.id);
                  setSelectedFolderId(null);
                  setSelectedTag(null);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-[var(--brand-soft)] text-[var(--brand-solid)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                }`}
              >
                <span className="flex items-center gap-2">
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </span>
                <span className="font-mono text-[10px] opacity-70">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Folders */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Folders
            </span>
            <button
              type="button"
              onClick={() => setAddingFolder((v) => !v)}
              aria-label="Add folder"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>
          {addingFolder && (
            <div className="flex items-center gap-1 px-1.5 py-1">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void handleCreateFolder();
                  }
                }}
                placeholder="Research"
                className="tracky-input py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleCreateFolder()}
                className="tracky-gradient-btn rounded-md p-1.5"
                aria-label="Create folder"
              >
                <Check className="h-3 w-3" />
              </button>
            </div>
          )}
          <div className="space-y-0.5">
            {data.folders.map((folder) => {
              const active = selectedFolderId === folder.id;
              const count = data.notes.filter(
                (n) => n.folderId === folder.id && !n.isArchived
              ).length;
              return (
                <div
                  key={folder.id}
                  className="group flex items-center justify-between rounded-lg pr-1 hover:bg-[var(--surface-hover)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setViewFilter("all");
                      setSelectedFolderId(folder.id);
                      setSelectedTag(null);
                      setMobileNavOpen(false);
                    }}
                    className={`flex flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      active
                        ? "bg-[var(--brand-soft)] text-[var(--brand-solid)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <Folder
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: folder.color }}
                    />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] group-hover:hidden pr-1.5">
                    {count}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFolder(folder.id)}
                    aria-label={`Delete folder ${folder.name}`}
                    className="hidden rounded p-1 text-[var(--text-muted)] hover:text-red-500 group-hover:block"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags */}
        {allTags.length > 0 && (
          <div className="space-y-1.5">
            <span className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tags
            </span>
            <div className="flex flex-wrap gap-1 px-2">
              {allTags.slice(0, 14).map(([tag, count]) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedTag(active ? null : tag);
                      setSelectedFolderId(null);
                      setViewFilter("all");
                      setMobileNavOpen(false);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? "bg-[var(--brand-solid)] text-white"
                        : "bg-[var(--surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Hash className="h-2.5 w-2.5 opacity-70" />
                    {tag}
                    <span className="opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tools */}
        <div className="space-y-1 pt-2 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={() => {
              setShowSnippetsModal(true);
              setMobileNavOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
          >
            <Code2 className="h-3.5 w-3.5 text-[var(--brand-solid)]" />
            Snippets & Prompts
            <span className="ml-auto font-mono text-[10px] text-[var(--text-muted)]">
              {data.snippets.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAiModal(true);
              setMobileNavOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
          >
            <Bot className="h-3.5 w-3.5 text-[var(--brand-solid)]" />
            AI & API (MCP)
            <span className="ml-auto rounded-full bg-sky-500/15 px-1.5 py-0.2 font-mono text-[9px] text-sky-600 dark:text-sky-300">
              {data.apiKeys.length}
            </span>
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-[var(--border)] px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[var(--text)]">
            {data.user.name}
          </p>
          <p className="truncate text-[10px] text-[var(--text-muted)]">
            {data.user.email}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          >
            {darkMode ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-red-500"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-shell)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 border-r border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-float)]">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close overlay"
            className="flex-1 bg-black/30"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Middle Note List Pane */}
      <section className="flex w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-subtle)] md:w-72 lg:w-80">
        {/* Search & New */}
        <div className="flex items-center gap-2 border-b border-[var(--border)] p-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open menu"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes…"
              className="tracky-input py-1.5 pl-8 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleCreateNote()}
            aria-label="Create new note"
            className="tracky-gradient-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Filter heading */}
        <div className="flex items-center justify-between px-3.5 py-2 text-[11px] font-medium text-[var(--text-muted)]">
          <span className="capitalize">
            {selectedFolderId
              ? data.folders.find((f) => f.id === selectedFolderId)?.name ||
                "Folder"
              : selectedTag
                ? `#${selectedTag}`
                : viewFilter === "all"
                  ? "All Notes"
                  : viewFilter}
          </span>
          <span className="font-mono">{filteredNotes.length}</span>
        </div>

        {/* Notes list */}
        <div className="tracky-scroll flex-1 overflow-y-auto px-2 pb-4 space-y-1.5">
          {filteredNotes.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-2">
              <FileText className="mx-auto h-6 w-6 text-[var(--text-muted)] opacity-60" />
              {searchQuery.trim() ? (
                <>
                  <p className="text-xs text-[var(--text-muted)]">
                    No results for “{searchQuery.trim()}”.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedFolderId(null);
                      setSelectedTag(null);
                    }}
                    className="text-xs font-medium text-[var(--brand-solid)] hover:underline"
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs font-medium text-[var(--text)]">
                    No notes yet
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Create a note to start writing or share context with AI.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCreateNote()}
                    className="text-xs font-medium text-[var(--brand-solid)] hover:underline"
                  >
                    Create a note
                  </button>
                </>
              )}
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = note.id === selectedNoteId;
              const check = countChecklist(note.content);
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedNoteId(note.id)}
                  className={`w-full rounded-xl p-3 text-left transition border ${
                    isSelected
                      ? "bg-[var(--surface)] border-[var(--brand-solid)]/40 shadow-[var(--shadow-sm)]"
                      : "bg-transparent border-transparent hover:bg-[var(--surface)]/70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-[var(--text)]">
                      {note.title || "Untitled Note"}
                    </h3>
                    {note.isPinned && (
                      <Pin className="h-3 w-3 shrink-0 text-[var(--brand-solid)] mt-0.5" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {note.summary || deriveSummary(note.content) || "Empty note"}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium ${
                        note.authorType === "ai"
                          ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                          : "bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {note.authorType === "ai" ? (
                        <Bot className="h-2.5 w-2.5" />
                      ) : (
                        <User className="h-2.5 w-2.5" />
                      )}
                      {note.authorType === "ai" ? "AI" : "Human"}
                    </span>
                    {check.total > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 font-mono text-emerald-700 dark:text-emerald-300">
                        <CheckSquare className="h-2.5 w-2.5" />
                        {check.done}/{check.total}
                      </span>
                    )}
                    {note.isPublic && (
                      <Globe className="h-3 w-3 text-[var(--brand-solid)]" />
                    )}
                    <span className="ml-auto text-[var(--text-muted)]">
                      {formatRelativeTime(note.updatedAt)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Right Editor Pane */}
      <main className="hidden flex-1 flex-col overflow-hidden bg-[var(--surface)] md:flex">
        {!activeNote ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <FileText className="h-10 w-10 text-[var(--text-muted)] opacity-50" />
            <h2 className="text-base font-semibold text-[var(--text)]">
              Select or create a note
            </h2>
            <p className="max-w-xs text-xs text-[var(--text-muted)]">
              Write in Markdown, track checklists, or connect your AI agent via
              REST API or MCP.
            </p>
            <button
              type="button"
              onClick={() => void handleCreateNote()}
              className="tracky-gradient-btn mt-1 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium"
            >
              <Plus className="h-3.5 w-3.5" />
              New Note
            </button>
          </div>
        ) : (
          <>
            {/* Top action bar */}
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                {/* Folder selector */}
                <select
                  value={activeNote.folderId || ""}
                  onChange={(e) =>
                    void persistNote(activeNote.id, {
                      folderId: e.target.value || null,
                    })
                  }
                  aria-label="Select folder"
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--text-secondary)] outline-none"
                >
                  <option value="">Unfiled</option>
                  {data.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                {/* Save state */}
                <span className="text-[11px] text-[var(--text-muted)]">
                  {saveState === "saving"
                    ? "Saving…"
                    : saveState === "saved"
                      ? "Saved"
                      : `v${activeNote.version}`}
                </span>
              </div>

              <div className="flex items-center gap-1">
                {/* Mode switcher */}
                <div className="mr-1 inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px] font-medium">
                  {(["edit", "split", "preview"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEditorMode(m)}
                      className={`rounded-md px-2 py-1 capitalize transition ${
                        editorMode === m
                          ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {activeNote.isTemplate && (
                  <button
                    type="button"
                    onClick={() => void handleCreateNote(activeNote)}
                    className="tracky-gradient-btn mr-1 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                  >
                    <Copy className="h-3 w-3" />
                    Use Template
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void persistNote(activeNote.id, {
                      title: draftTitle.trim() || "Untitled Note",
                      content: draftContent,
                      saveRevision: true,
                      changeSummary: "Manual snapshot",
                    }).then((n) => {
                      if (n) {
                        showToast(`Saved snapshot v${n.version}`);
                      }
                    })
                  }
                  title="Save version snapshot"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <Save className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(true)}
                  title="Version history"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <History className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void persistNote(activeNote.id, {
                      isPinned: !activeNote.isPinned,
                    })
                  }
                  title={activeNote.isPinned ? "Unpin note" : "Pin note"}
                  className={`rounded-lg p-1.5 transition ${
                    activeNote.isPinned
                      ? "bg-[var(--brand-soft)] text-[var(--brand-solid)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <Pin className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleShare()}
                  title={
                    activeNote.isPublic
                      ? "Public share enabled (click to disable)"
                      : "Share publicly"
                  }
                  className={`rounded-lg p-1.5 transition ${
                    activeNote.isPublic
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  {shareCopied ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMd}
                  title="Download Markdown"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void persistNote(activeNote.id, {
                      isArchived: !activeNote.isArchived,
                    }).then(() =>
                      showToast(
                        activeNote.isArchived ? "Note restored" : "Archived"
                      )
                    )
                  }
                  title={activeNote.isArchived ? "Unarchive" : "Archive"}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <Archive className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteNote(activeNote.id)}
                  title="Delete note"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Title & Tags row */}
            <div className="border-b border-[var(--border)] px-6 py-3.5 space-y-2">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftTitle(val);
                  scheduleAutoSave(activeNote.id, val, draftContent, draftTags);
                }}
                placeholder="Note title…"
                className="w-full bg-transparent text-2xl font-bold tracking-tight text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]/50"
              />
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 flex-1 min-w-[180px]">
                  <Hash className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={draftTags}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftTags(val);
                      scheduleAutoSave(
                        activeNote.id,
                        draftTitle,
                        draftContent,
                        val
                      );
                    }}
                    placeholder="Add tags (comma-separated)…"
                    className="w-full bg-transparent text-xs text-[var(--text-secondary)] outline-none placeholder:text-[var(--text-muted)]/70"
                  />
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    activeNote.authorType === "ai"
                      ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                      : "bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                  }`}
                >
                  {activeNote.authorType === "ai" ? (
                    <Bot className="h-2.5 w-2.5" />
                  ) : (
                    <User className="h-2.5 w-2.5" />
                  )}
                  Last edit: {activeNote.authorName}
                </span>
                {activeNote.isPublic && activeNote.shareSlug && (
                  <a
                    href={`/s/${activeNote.shareSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                  >
                    <Eye className="h-2.5 w-2.5" />
                    Public link
                  </a>
                )}
              </div>
            </div>

            {/* Formatting toolbar (only in edit/split) */}
            {editorMode !== "preview" && (
              <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 px-5 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n## Heading\n")}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  <Heading2 className="h-3.5 w-3.5" />
                  H2
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("**bold**")}
                  className="rounded-md px-2 py-1 font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n- [ ] Task item")}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  Checklist
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertMarkdown("\n```bash\n# command here\n```\n")
                  }
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Code
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n> Quote\n")}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  <Quote className="h-3.5 w-3.5" />
                  Quote
                </button>
                <button
                  type="button"
                  onClick={() => setShowSnippetsModal(true)}
                  className="ml-auto inline-flex items-center gap-1 rounded-md bg-[var(--brand-soft)] px-2 py-1 font-medium text-[var(--brand-solid)] hover:opacity-90"
                >
                  <Plus className="h-3 w-3" />
                  Insert Snippet
                </button>
              </div>
            )}

            {/* Editor / Preview body */}
            <div
              className={`grid flex-1 overflow-hidden ${
                editorMode === "split" ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              {editorMode !== "preview" && (
                <div
                  className={`flex flex-col overflow-hidden ${
                    editorMode === "split"
                      ? "border-r border-[var(--border)]"
                      : ""
                  }`}
                >
                  <textarea
                    ref={textareaRef}
                    value={draftContent}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftContent(val);
                      scheduleAutoSave(
                        activeNote.id,
                        draftTitle,
                        val,
                        draftTags
                      );
                    }}
                    placeholder="Start writing in Markdown… Use - [ ] for checklists, ``` for code blocks."
                    className="tracky-scroll h-full w-full resize-none bg-transparent p-6 font-mono text-[13.5px] leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]/60"
                  />
                </div>
              )}

              {editorMode !== "edit" && (
                <div className="tracky-scroll h-full overflow-y-auto p-6">
                  <MarkdownPreview
                    content={draftContent}
                    onToggleChecklist={handleToggleChecklist}
                  />
                </div>
              )}
            </div>

            {/* Bottom status bar */}
            <footer className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-1.5 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span>{wordCount(draftContent)} words</span>
                <span>{draftContent.length} chars</span>
                <span className="font-mono text-[10px]">
                  ID: {activeNote.id}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={`/api/notes/${encodeURIComponent(activeNote.id)}/raw`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[var(--text)] hover:underline"
                >
                  Raw .md
                </a>
                <button
                  type="button"
                  onClick={() => setShowAiModal(true)}
                  className="hover:text-[var(--brand-solid)]"
                >
                  AI API / MCP
                </button>
              </div>
            </footer>
          </>
        )}
      </main>

      {/* Modals & Drawers */}
      {showAiModal && (
        <AiApiPanel
          apiKeys={data.apiKeys}
          workspaceId={data.workspace.id}
          onClose={() => setShowAiModal(false)}
          onRefresh={() => loadWorkspace(data.workspace.id)}
          onToast={showToast}
        />
      )}

      {showSnippetsModal && (
        <SnippetsPanel
          snippets={data.snippets}
          workspaceId={data.workspace.id}
          onClose={() => setShowSnippetsModal(false)}
          onInsert={activeNote ? handleInsertSnippet : undefined}
          onRefresh={() => loadWorkspace(data.workspace.id)}
          onToast={showToast}
        />
      )}

      {showHistoryDrawer && activeNote && (
        <HistoryDrawer
          noteId={activeNote.id}
          onClose={() => setShowHistoryDrawer(false)}
          onRestored={(note) => {
            patchNoteState(note);
            setDraftTitle(note.title);
            setDraftContent(note.content);
          }}
          onToast={showToast}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-[60] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--text)] shadow-[var(--shadow-float)]">
          {toast}
        </div>
      )}
    </div>
  );
}
