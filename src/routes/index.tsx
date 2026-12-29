import { createFileRoute } from "@tanstack/react-router";
import {
  Archive,
  ArrowLeft,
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
  MoreHorizontal,
  PanelLeft,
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
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
  const [mobilePane, setMobilePane] = useState<"list" | "editor">("list");

  // Editor state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftTags, setDraftTags] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const [editorMode, setEditorMode] = useState<EditorMode>("edit");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // UI chrome
  const [darkMode, setDarkMode] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showSnippetsModal, setShowSnippetsModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<
    | { id: string; kind: "note"; name: string }
    | { id: string; kind: "folder"; name: string }
    | null
  >(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [addingFolder, setAddingFolder] = useState(false);
  const [toast, setToast] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 2400);
  }, []);

  // Manage More dropdown focus, Arrow/Home/End navigation, outside click, and Escape return
  useEffect(() => {
    if (!moreMenuOpen) {
      return;
    }
    const menuEl = moreMenuRef.current?.querySelector('[role="menu"]');
    const firstItem = menuEl?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]'
    );
    requestAnimationFrame(() => firstItem?.focus());

    const onDown = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMoreMenuOpen(false);
        moreButtonRef.current?.focus();
        return;
      }
      if (!menuEl) {
        return;
      }
      const items = Array.from(
        menuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      );
      if (items.length === 0) {
        return;
      }
      const activeIdx = items.indexOf(
        document.activeElement as HTMLButtonElement
      );
      if (e.key === "ArrowDown") {
        e.preventDefault();
        items[(activeIdx + 1) % items.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        items[(activeIdx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [moreMenuOpen]);

  // Manage mobile navigation drawer focus and Escape return
  useEffect(() => {
    if (!mobileNavOpen) {
      return;
    }
    requestAnimationFrame(() => mobileCloseRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileNavOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileNavOpen]);

  useEffect(() => {
    const saved = localStorage.getItem("notey-theme");
    if (saved === "dark") {
      setDarkMode(true);
      document.documentElement.setAttribute("data-theme", "dark");
    }
    // Use comfortable Split view automatically on wide desktop screens
    if (window.innerWidth >= 1400) {
      setEditorMode("split");
    }
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    const root = document.documentElement;
    root.classList.add("notey-theme-switching");
    setDarkMode(next);
    if (next) {
      root.setAttribute("data-theme", "dark");
      localStorage.setItem("notey-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
      localStorage.setItem("notey-theme", "light");
    }
    // Force style flush, then re-enable transitions on the next frame
    void root.offsetHeight;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove("notey-theme-switching");
      });
    });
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
    setMobilePane("editor");
    if (editorMode === "preview") {
      setEditorMode("edit");
    }
    showToast(fromTemplate ? "Note created from template" : "Note created");
  };

  const executeDeleteNote = async (noteId: string) => {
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
        setMobilePane("list");
      }
      return { ...prev, notes: nextNotes };
    });
    setConfirmDelete(null);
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

  const executeDeleteFolder = async (folderId: string) => {
    const res = await fetch(
      `/api/folders?id=${encodeURIComponent(folderId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      if (selectedFolderId === folderId) {
        setSelectedFolderId(null);
      }
      await loadWorkspace(activeWorkspaceId);
      setConfirmDelete(null);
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
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-shell)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  if (!data) {
    return <AuthScreen onAuthenticated={() => void loadWorkspace()} />;
  }

  const userInitials = data.user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "U";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--surface-subtle)]/70">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_1px_2px_rgba(15,23,42,0.12)] dark:border-white/15"
            style={{ background: "var(--brand-gradient)" }}
          >
            <FileText className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)]">
                Notey
              </span>
              <span className="rounded-md bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.02em] text-[var(--brand-solid)]">
                AI
              </span>
            </div>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {data.workspace.name}
            </p>
          </div>
        </div>
        <button
          ref={mobileCloseRef}
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            menuTriggerRef.current?.focus();
          }}
          className="notey-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable nav */}
      <div className="tracky-scroll flex-1 overflow-y-auto px-2.5 py-3.5 space-y-6">
        {/* Views */}
        <nav aria-label="Views" className="space-y-0.5">
          {[
            {
              id: "all" as const,
              label: "All notes",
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
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setViewFilter(item.id);
                  setSelectedFolderId(null);
                  setSelectedTag(null);
                  setMobileNavOpen(false);
                  setMobilePane("list");
                }}
                className={`notey-press flex w-full items-center justify-between rounded-lg border py-1.5 pl-2 pr-2.5 text-[14px] font-medium lg:text-[13px] ${
                  active
                    ? "border-transparent bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-border)]"
                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <item.icon
                    className={`h-4 w-4 shrink-0 lg:h-[15px] lg:w-[15px] ${active ? "text-[var(--brand-solid)]" : "text-[var(--text-muted)]"}`}
                    strokeWidth={active ? 2 : 1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`tabular-nums rounded-md px-1.5 py-0.5 font-mono text-[11px] leading-none ${
                    active
                      ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-solid)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Folders */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold tracking-[0.02em] text-[var(--text-muted)]">
              Folders
            </span>
            <button
              type="button"
              onClick={() => setAddingFolder((v) => !v)}
              aria-label="Add folder"
              className="notey-press rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
            >
              <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          {addingFolder && (
            <div className="flex items-center gap-1.5 px-1 pb-1">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void handleCreateFolder();
                  } else if (e.key === "Escape") {
                    setAddingFolder(false);
                  }
                }}
                placeholder="Research"
                className="tracky-input py-1.5 text-base sm:text-xs"
              />
              <button
                type="button"
                onClick={() => void handleCreateFolder()}
                className="tracky-gradient-btn shrink-0 rounded-lg p-1.5"
                aria-label="Create folder"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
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
                  className={`group flex items-center justify-between rounded-lg border pr-1.5 transition-[background-color,box-shadow] duration-150 ${
                    active
                      ? "border-transparent bg-[var(--surface)] shadow-[var(--shadow-border)]"
                      : "border-transparent hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setViewFilter("all");
                      setSelectedFolderId(folder.id);
                      setSelectedTag(null);
                      setMobileNavOpen(false);
                      setMobilePane("list");
                    }}
                    className={`flex min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-2 pr-1 text-left text-[14px] font-medium lg:text-[13px] ${
                      active
                        ? "text-[var(--text)]"
                        : "text-[var(--text-secondary)] group-hover:text-[var(--text)]"
                    }`}
                  >
                    <Folder
                      className="h-4 w-4 shrink-0 lg:h-[15px] lg:w-[15px]"
                      style={{
                        color: folder.color,
                        fill: active ? folder.color : "transparent",
                        fillOpacity: active ? 0.16 : 0,
                      }}
                      strokeWidth={active ? 2 : 1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <div className="relative flex shrink-0 items-center justify-end">
                    <span className="tabular-nums px-1 font-mono text-[11px] text-[var(--text-muted)] transition-opacity duration-150 group-hover:opacity-0 group-focus-within:opacity-0">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          kind: "folder",
                          id: folder.id,
                          name: folder.name,
                        })
                      }
                      aria-label={`Delete folder ${folder.name}`}
                      className="notey-press absolute right-0 rounded-md p-1 text-[var(--text-muted)] opacity-0 transition-opacity duration-150 hover:bg-red-500/10 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags */}
        {allTags.length > 0 && (
          <div className="space-y-2">
            <span className="px-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--text-muted)]">
              Tags
            </span>
            <div className="flex flex-wrap gap-1.5 px-1.5">
              {allTags.slice(0, 14).map(([tag, count]) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedTag(active ? null : tag);
                      setSelectedFolderId(null);
                      setViewFilter("all");
                      setMobileNavOpen(false);
                      setMobilePane("list");
                    }}
                    className={`notey-press inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11.5px] font-medium leading-none ${
                      active
                        ? "border-transparent bg-[var(--brand-solid)] text-white shadow-xs"
                        : "border-transparent bg-[var(--surface)] text-[var(--text-secondary)] shadow-[var(--shadow-border)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Hash
                      className="h-2.5 w-2.5 shrink-0 opacity-65"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>{tag}</span>
                    <span className="tabular-nums opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tools & AI */}
        <div className="space-y-1.5">
          <span className="px-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--text-muted)]">
            Tools
          </span>
          <div className="space-y-0.5">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                setShowSnippetsModal(true);
                setMobileNavOpen(false);
              }}
              className="notey-press flex w-full items-center gap-2.5 rounded-lg border border-transparent py-1.5 pl-2 pr-2.5 text-[14px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] lg:text-[13px]"
            >
              <Code2
                className="h-4 w-4 shrink-0 text-[var(--brand-solid)] lg:h-[15px] lg:w-[15px]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate">Snippets and prompts</span>
              <span className="tabular-nums ml-auto font-mono text-[11px] text-[var(--text-muted)]">
                {data.snippets.length}
              </span>
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                setShowAiModal(true);
                setMobileNavOpen(false);
              }}
              className="notey-press flex w-full items-center gap-2.5 rounded-lg border border-transparent py-1.5 pl-2 pr-2.5 text-[14px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] lg:text-[13px]"
            >
              <Bot
                className="h-4 w-4 shrink-0 text-[var(--brand-solid)] lg:h-[15px] lg:w-[15px]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate">AI and API (MCP)</span>
              <span className="tabular-nums ml-auto rounded-md bg-sky-500/15 px-1.5 py-0.5 font-mono text-[11px] leading-none text-sky-700 dark:text-sky-300">
                {data.apiKeys.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Footer user card */}
      <div className="border-t border-[var(--border)] bg-[var(--surface)]/80 p-2.5">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-transparent bg-[var(--surface)] px-2 py-1.5 shadow-[var(--shadow-border)]">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[11px] font-semibold text-[var(--brand-solid)] ring-1 ring-inset ring-black/5 dark:ring-white/10">
              {userInitials}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12.5px] font-semibold text-[var(--text)]">
                {data.user.name}
              </p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {data.user.email}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="notey-press flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
            >
              {darkMode ? (
                <Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="notey-press flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-600"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const currentViewLabel = selectedFolderId
    ? data.folders.find((f) => f.id === selectedFolderId)?.name || "Folder"
    : selectedTag
      ? `#${selectedTag}`
      : viewFilter === "all"
        ? "All notes"
        : viewFilter;

  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--bg-shell)] text-[var(--text)]">
      {/* Skip to editor link for keyboard users */}
      <a
        href="#main-editor"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-[var(--brand-solid)] focus:px-3.5 focus:py-2 focus:text-xs focus:font-medium focus:text-white focus:shadow-[var(--shadow-float)]"
      >
        Skip to editor
      </a>

      {/* Desktop Collapsible Sidebar */}
      {desktopSidebarOpen && (
        <aside
          id="desktop-sidebar"
          aria-label="Sidebar"
          className="hidden w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:block"
        >
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-40 flex lg:hidden"
        >
          <div className="notey-drawer-left-in w-64 max-w-[82vw] border-r border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-float)]">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="notey-backdrop-in flex-1 bg-black/35"
            onClick={() => {
              setMobileNavOpen(false);
              menuTriggerRef.current?.focus();
            }}
          />
        </div>
      )}

      {/* Middle Note List Pane */}
      <section
        aria-label="Notes list"
        className={`${
          mobilePane === "editor" ? "hidden md:flex" : "flex"
        } w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-subtle)] md:w-72`}
      >
        {/* Top search bar */}
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--border)] px-3">
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-drawer"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes…"
              aria-label="Search notes"
              className="tracky-input py-1.5 pl-8 pr-2.5 text-base sm:text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleCreateNote()}
            aria-label="Create new note"
            className="tracky-gradient-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* List meta header */}
        <div className="flex items-center justify-between px-3.5 py-2 text-[11px] font-medium text-[var(--text-muted)]">
          <span className="truncate capitalize">{currentViewLabel}</span>
          <span className="tabular-nums font-mono">{filteredNotes.length}</span>
        </div>

        {/* Notes list */}
        <div className="tracky-scroll flex-1 overflow-y-auto px-2 pb-4 space-y-1">
          {filteredNotes.length === 0 ? (
            <div className="px-4 py-14 text-center space-y-2">
              <FileText
                className="mx-auto h-6 w-6 text-[var(--text-muted)] opacity-50"
                aria-hidden="true"
              />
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
                  onClick={() => {
                    setSelectedNoteId(note.id);
                    setMobilePane("editor");
                  }}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left transition ${
                    isSelected
                      ? "border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-sm)]"
                      : "border-transparent bg-transparent hover:bg-[var(--surface)]/70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 truncate text-[15px] font-semibold leading-[1.35] text-[var(--text)] sm:text-[14px]">
                      {note.title || "Untitled note"}
                    </h3>
                    {note.isPinned && (
                      <Pin
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-solid)]"
                        aria-label="Pinned"
                      />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13.5px] leading-[1.5] text-[var(--text-muted)] sm:text-[12.5px]">
                    {note.summary || deriveSummary(note.content) || "Empty note"}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium ${
                        note.authorType === "ai"
                          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          : "bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {note.authorType === "ai" ? (
                        <Bot className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <User className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      )}
                      {note.authorType === "ai" ? "AI" : "Human"}
                    </span>
                    {check.total > 0 && (
                      <span className="tabular-nums inline-flex items-center gap-0.5 rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-mono text-emerald-700 dark:text-emerald-300">
                        <CheckSquare className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        {check.done}/{check.total}
                      </span>
                    )}
                    {note.isPublic && (
                      <Globe
                        className="h-3 w-3 shrink-0 text-[var(--brand-solid)]"
                        aria-label="Shared publicly"
                      />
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

      {/* Right Editor Pane — visible on mobile when mobilePane === "editor" */}
      <main
        id="main-editor"
        tabIndex={-1}
        className={`${
          mobilePane === "editor" ? "flex" : "hidden md:flex"
        } min-w-0 flex-1 flex-col overflow-hidden bg-[var(--surface)] outline-none`}
      >
        {!activeNote ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <FileText
              className="h-10 w-10 text-[var(--text-muted)] opacity-40"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[var(--text)]">
              Select or create a note
            </h2>
            <p className="max-w-xs text-xs text-[var(--text-muted)]">
              Write in Markdown, track checklists, or connect AI agents via REST
              API or MCP.
            </p>
            <button
              type="button"
              onClick={() => void handleCreateNote()}
              className="tracky-gradient-btn mt-1 inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New note
            </button>
          </div>
        ) : (
          <>
            {/* Clean shadcn/ui Editor Header */}
            <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-1.5">
                {/* Mobile Back button */}
                <button
                  type="button"
                  onClick={() => setMobilePane("list")}
                  aria-label="Back to notes list"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Notes
                </button>

                {/* Desktop Sidebar Toggle */}
                <button
                  type="button"
                  onClick={() => setDesktopSidebarOpen((v) => !v)}
                  aria-expanded={desktopSidebarOpen}
                  aria-controls="desktop-sidebar"
                  aria-label={
                    desktopSidebarOpen ? "Hide sidebar" : "Show sidebar"
                  }
                  className="hidden rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] lg:inline-flex"
                >
                  <PanelLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                {/* Folder selector */}
                <select
                  value={activeNote.folderId || ""}
                  onChange={(e) =>
                    void persistNote(activeNote.id, {
                      folderId: e.target.value || null,
                    })
                  }
                  aria-label="Note folder"
                  className="hidden rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--text-secondary)] outline-none hover:bg-[var(--surface-hover)] sm:block"
                >
                  <option value="">Unfiled</option>
                  {data.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                {/* Save state */}
                <span className="tabular-nums truncate px-1.5 text-[11px] text-[var(--text-muted)]">
                  {saveState === "saving"
                    ? "Saving…"
                    : saveState === "saved"
                      ? "Saved"
                      : `v${activeNote.version}`}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {/* Segmented mode switcher (APG roving-tabindex tablist) */}
                <div
                  role="tablist"
                  aria-label="Editor view mode"
                  onKeyDown={(e) => {
                    const modes: EditorMode[] = ["edit", "split", "preview"];
                    const idx = modes.indexOf(editorMode);
                    if (e.key === "ArrowRight") {
                      e.preventDefault();
                      const next = modes[(idx + 1) % modes.length];
                      setEditorMode(next);
                      const btn = e.currentTarget.querySelectorAll<HTMLButtonElement>(
                        '[role="tab"]'
                      )[(idx + 1) % modes.length];
                      btn?.focus();
                    } else if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      const prev =
                        modes[(idx - 1 + modes.length) % modes.length];
                      setEditorMode(prev);
                      const btn = e.currentTarget.querySelectorAll<HTMLButtonElement>(
                        '[role="tab"]'
                      )[(idx - 1 + modes.length) % modes.length];
                      btn?.focus();
                    } else if (e.key === "Home") {
                      e.preventDefault();
                      setEditorMode("edit");
                      e.currentTarget
                        .querySelectorAll<HTMLButtonElement>('[role="tab"]')[0]
                        ?.focus();
                    } else if (e.key === "End") {
                      e.preventDefault();
                      setEditorMode("preview");
                      e.currentTarget
                        .querySelectorAll<HTMLButtonElement>('[role="tab"]')[2]
                        ?.focus();
                    }
                  }}
                  className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px] font-medium"
                >
                  {(["edit", "split", "preview"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      tabIndex={editorMode === m ? 0 : -1}
                      aria-selected={editorMode === m}
                      onClick={() => setEditorMode(m)}
                      className={`${
                        m === "split" ? "hidden sm:inline-flex" : "inline-flex"
                      } items-center rounded-md px-2.5 py-1 capitalize transition ${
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
                    className="tracky-gradient-btn hidden items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium sm:inline-flex"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Use template
                  </button>
                )}

                {/* Share primary utility button */}
                <button
                  type="button"
                  onClick={() => void handleToggleShare()}
                  aria-pressed={activeNote.isPublic}
                  aria-label={
                    activeNote.isPublic
                      ? "Disable public link"
                      : "Enable public link"
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                    activeNote.isPublic
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  {shareCopied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {activeNote.isPublic ? "Shared" : "Share"}
                  </span>
                </button>

                {/* Overflow More menu for secondary actions */}
                <div ref={moreMenuRef} className="relative">
                  <button
                    ref={moreButtonRef}
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    aria-label="More note actions"
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                    aria-controls="note-more-menu"
                    className="notey-press inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>

                  {moreMenuOpen && (
                    <div
                      id="note-more-menu"
                      role="menu"
                      aria-label="Note actions"
                      className="notey-menu-in absolute right-0 top-10 z-30 w-52 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-float)]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          moreButtonRef.current?.focus();
                          void persistNote(activeNote.id, {
                            title: draftTitle.trim() || "Untitled note",
                            content: draftContent,
                            saveRevision: true,
                            changeSummary: "Manual snapshot",
                          }).then((n) => {
                            if (n) {
                              showToast(`Saved snapshot v${n.version}`);
                            }
                          });
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:bg-[var(--surface-hover)] focus-visible:text-[var(--text)]"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        Save snapshot
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setShowHistoryDrawer(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:bg-[var(--surface-hover)] focus-visible:text-[var(--text)]"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        Version history
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          moreButtonRef.current?.focus();
                          void persistNote(activeNote.id, {
                            isPinned: !activeNote.isPinned,
                          });
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:bg-[var(--surface-hover)] focus-visible:text-[var(--text)]"
                      >
                        <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                        {activeNote.isPinned ? "Unpin note" : "Pin note"}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          moreButtonRef.current?.focus();
                          handleDownloadMd();
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:bg-[var(--surface-hover)] focus-visible:text-[var(--text)]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download Markdown
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          moreButtonRef.current?.focus();
                          void persistNote(activeNote.id, {
                            isArchived: !activeNote.isArchived,
                          }).then(() =>
                            showToast(
                              activeNote.isArchived
                                ? "Note restored"
                                : "Note archived"
                            )
                          );
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:bg-[var(--surface-hover)] focus-visible:text-[var(--text)]"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        {activeNote.isArchived ? "Unarchive note" : "Archive note"}
                      </button>
                      <div className="my-1 border-t border-[var(--border)]" />
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setConfirmDelete({
                            kind: "note",
                            id: activeNote.id,
                            name: activeNote.title || "Untitled note",
                          });
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-red-600 hover:bg-red-500/10 focus-visible:bg-red-500/10 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete note
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* Title & Metadata header */}
            <div className="border-b border-[var(--border)] px-5 py-4 sm:px-8 space-y-2.5">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftTitle(val);
                  scheduleAutoSave(activeNote.id, val, draftContent, draftTags);
                }}
                placeholder="Untitled note"
                aria-label="Note title"
                className="w-full bg-transparent text-2xl font-bold tracking-tight text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]/50"
              />
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-[160px] flex-1 items-center gap-1.5">
                  <Hash
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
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
                    placeholder="spec, ai, draft"
                    aria-label="Note tags"
                    className="w-full bg-transparent text-base text-[var(--text-secondary)] outline-none placeholder:text-[var(--text-muted)]/60 sm:text-xs"
                  />
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    activeNote.authorType === "ai"
                      ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                      : "bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                  }`}
                >
                  {activeNote.authorType === "ai" ? (
                    <Bot className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  {activeNote.authorName}
                </span>
                {activeNote.isPublic && activeNote.shareSlug && (
                  <a
                    href={`/s/${activeNote.shareSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                  >
                    <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                    View public link
                  </a>
                )}
              </div>
            </div>

            {/* Clean Formatting Toolbar (edit/split only) */}
            {editorMode !== "preview" && (
              <div
                role="toolbar"
                aria-label="Markdown formatting"
                className="flex flex-wrap items-center gap-1 border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 px-4 py-1.5 text-xs sm:px-7"
              >
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n## Heading\n")}
                  aria-label="Insert heading 2"
                  className="inline-flex h-8 items-center justify-center rounded-md px-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <Heading2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("**bold**")}
                  aria-label="Insert bold text"
                  className="inline-flex h-8 items-center justify-center rounded-md px-2.5 font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n- [ ] Task item")}
                  aria-label="Insert checklist item"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Checklist</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertMarkdown("\n```bash\n# command here\n```\n")
                  }
                  aria-label="Insert code block"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertMarkdown("\n> Quote\n")}
                  aria-label="Insert quote"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                >
                  <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Quote</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSnippetsModal(true)}
                  className="ml-auto inline-flex h-8 items-center gap-1 rounded-md bg-[var(--brand-soft)] px-2.5 font-medium text-[var(--brand-solid)] transition hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Insert snippet
                </button>
              </div>
            )}

            {/* Editor / Preview body */}
            <div
              key={`${activeNote.id}-${editorMode}`}
              className={`notey-fade-swap grid flex-1 overflow-hidden ${
                editorMode === "split" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {editorMode !== "preview" && (
                <div
                  className={`flex min-w-0 flex-col overflow-hidden ${
                    editorMode === "split"
                      ? "border-b border-[var(--border)] sm:border-b-0 sm:border-r"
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
                    placeholder="Start writing in Markdown… Use - [ ] for checklists and ``` for code blocks."
                    aria-label="Note content"
                    className="tracky-scroll h-full w-full resize-none bg-transparent px-5 py-5 font-mono text-[16px] leading-[1.65] text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]/60 sm:px-8 sm:text-[14.5px] sm:leading-[1.7]"
                  />
                </div>
              )}

              {editorMode !== "edit" && (
                <div className="tracky-scroll h-full min-w-0 overflow-y-auto px-5 py-5 sm:px-8">
                  <MarkdownPreview
                    content={draftContent}
                    onToggleChecklist={handleToggleChecklist}
                  />
                </div>
              )}
            </div>

            {/* Bottom status bar */}
            <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-[12px] text-[var(--text-muted)] sm:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <span className="tabular-nums whitespace-nowrap">
                  {wordCount(draftContent)} words
                </span>
                <span className="tabular-nums hidden whitespace-nowrap sm:inline">
                  {draftContent.length} chars
                </span>
                <span className="hidden truncate font-mono text-[10px] md:inline">
                  {activeNote.id}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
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

      {confirmDelete && (
        <ConfirmDialog
          title={
            confirmDelete.kind === "note" ? "Delete note?" : "Delete folder?"
          }
          description={
            confirmDelete.kind === "note"
              ? `This permanently deletes “${confirmDelete.name}” and its version history. This cannot be undone.`
              : `This deletes the folder “${confirmDelete.name}”. Notes inside will remain in Unfiled.`
          }
          confirmLabel={
            confirmDelete.kind === "note" ? "Delete note" : "Delete folder"
          }
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            if (confirmDelete.kind === "note") {
              void executeDeleteNote(confirmDelete.id);
            } else {
              void executeDeleteFolder(confirmDelete.id);
            }
          }}
        />
      )}

      {/* Persistent polite live region for toast notifications */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`pointer-events-none fixed bottom-4 right-4 z-[60] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] shadow-[var(--shadow-float)] transition-[opacity,transform] duration-150 ease-out ${
          toast ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        {toast}
      </div>
    </div>
  );
}
