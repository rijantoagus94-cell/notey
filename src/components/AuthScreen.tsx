import {
  Bot,
  FileText,
  History,
  Loader2,
  Share2,
  Sparkles,
  Terminal,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

interface AuthScreenProps {
  onAuthenticated: () => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        const res = await authClient.signIn.email({ email, password });
        if (res.error) {
          setError(
            res.error.message ||
              "Email or password does not match. Check both fields and try again."
          );
          return;
        }
      } else {
        const res = await authClient.signUp.email({
          email,
          password,
          name: name.trim() || email.split("@")[0] || "User",
        });
        if (res.error) {
          setError(
            res.error.message ||
              "Unable to create account. Try a different email or password."
          );
          return;
        }
      }
      onAuthenticated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete your request. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/demo", { method: "POST" });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(
          payload.error || "Unable to open the demo workspace. Try again."
        );
        return;
      }
      onAuthenticated();
    } catch {
      setError(
        "Unable to reach the server. Check your connection and try again."
      );
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-shell)] px-4 py-10 sm:py-16">
      <div className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        {/* Left: Calm brand introduction */}
        <div className="space-y-6">
          <div
            className="notey-stagger-in inline-flex items-center gap-2.5"
            style={{ animationDelay: "0ms" }}
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ background: "var(--brand-gradient)" }}
            >
              <FileText className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[var(--text)]">
              Notey
            </span>
            <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-solid)]">
              Human + AI
            </span>
          </div>

          <div
            className="notey-stagger-in space-y-3"
            style={{ animationDelay: "100ms" }}
          >
            <h1 className="font-display text-balance text-3xl font-semibold leading-[1.15] tracking-[-0.02em] text-[var(--text)] sm:text-[2.65rem]">
              A calm notepad built for both humans and AI agents.
            </h1>
            <p className="max-w-[56ch] text-pretty text-[16px] leading-[1.65] text-[var(--text-secondary)]">
              Write Markdown notes, checklists, and reusable snippets in one
              workspace, then let AI assistants read, search, and append via REST
              API or MCP Server with full version history.
            </p>
          </div>

          <div
            className="notey-stagger-in grid gap-3 sm:grid-cols-2"
            style={{ animationDelay: "200ms" }}
          >
            {[
              {
                icon: Bot,
                title: "Native MCP & REST API",
                desc: "Scoped API keys, raw .md endpoints, /llms.txt, and OpenAPI 3.1.",
              },
              {
                icon: History,
                title: "Human vs AI revisions",
                desc: "Every edit is attributed and restorable from version history.",
              },
              {
                icon: Terminal,
                title: "Snippets and templates",
                desc: "Save reusable prompts, code blocks, and note blueprints.",
              },
              {
                icon: Share2,
                title: "Public share links",
                desc: "Publish any note read-only with a clean link or raw URL.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="tracky-card rounded-xl p-3.5 space-y-1"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <item.icon className="h-4 w-4 text-[var(--brand-solid)]" />
                  {item.title}
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Auth card */}
        <div
          className="notey-stagger-in tracky-card rounded-2xl p-6 sm:p-7 space-y-5"
          style={{ animationDelay: "150ms" }}
        >
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[var(--text)]">
              {mode === "signin" ? "Welcome back" : "Create your notepad"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {mode === "signin"
                ? "Sign in to open your notes and API keys."
                : "Start writing and connect AI agents in under a minute."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={demoLoading}
            className="tracky-gradient-btn flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-70"
          >
            {demoLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Try demo workspace
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[var(--border)]" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              or continue with email
            </span>
            <div className="flex-1 border-t border-[var(--border)]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-name"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="tracky-input"
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="auth-email"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="tracky-input"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="auth-password"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="tracky-input"
              />
              {mode === "signup" && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Use at least 8 characters.
                </p>
              )}
            </div>

            {error && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--surface-hover)] disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="text-center text-xs text-[var(--text-muted)]">
            {mode === "signin" ? (
              <>
                New to Notey?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                  }}
                  className="font-medium text-[var(--brand-solid)] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                  }}
                  className="font-medium text-[var(--brand-solid)] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
