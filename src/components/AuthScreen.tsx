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
            <span className="font-display text-xl font-semibold tracking-[-0.015em] text-[var(--text)]">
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
              One notepad for humans and AI agents.
            </h1>
            <p className="max-w-[56ch] text-pretty text-[16px] leading-[1.65] text-[var(--text-secondary)]">
              Write Markdown notes, checklists, and snippets. Let AI agents
              read, search, and append through the REST API or MCP server, with
              every edit saved in version history.
            </p>
          </div>

          <div
            className="notey-stagger-in grid gap-3 sm:grid-cols-2"
            style={{ animationDelay: "200ms" }}
          >
            {[
              {
                icon: Bot,
                title: "MCP and REST API",
                desc: "Connect AI agents with API keys, raw .md URLs, and OpenAPI 3.1.",
              },
              {
                icon: History,
                title: "Version history",
                desc: "See who edited each revision—human or AI—and restore anytime.",
              },
              {
                icon: Terminal,
                title: "Snippets and templates",
                desc: "Reuse prompts, code blocks, and note templates across folders.",
              },
              {
                icon: Share2,
                title: "Public links",
                desc: "Share any note read-only as a clean page or raw Markdown.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="tracky-card rounded-xl p-3.5 space-y-1"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <item.icon className="h-4 w-4 shrink-0 text-[var(--brand-solid)]" aria-hidden="true" />
                  {item.title}
                </div>
                <p className="text-[13px] leading-[1.5] text-[var(--text-muted)]">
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
              {mode === "signin" ? "Sign in to Notey" : "Create account"}
            </h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              {mode === "signin"
                ? "Open your notes, folders, and API keys."
                : "Start writing and connect AI agents."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={demoLoading}
            className="tracky-gradient-btn flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-70"
          >
            {demoLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            Try demo workspace
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[var(--border)]" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)]">
              or use email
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
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="tracky-input text-base sm:text-sm"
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
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="tracky-input text-base sm:text-sm"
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
                name="password"
                type="password"
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="tracky-input text-base sm:text-sm"
              />
              {mode === "signup" && (
                <p className="text-[12px] text-[var(--text-muted)]">
                  Use at least 8 characters.
                </p>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-500/10 px-3 py-2 text-[13px] text-red-600 dark:text-red-400"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="notey-press flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
            >
              {loading && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="text-center text-[13px] text-[var(--text-muted)]">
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
                  Create account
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
