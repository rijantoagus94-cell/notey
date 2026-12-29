import { Check, Copy } from "lucide-react";
import { type ReactNode, useState } from "react";

interface MarkdownPreviewProps {
  content: string;
  onToggleChecklist?: (lineIndex: number) => void;
}

function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    // Inline code
    const codeMatch = remaining.match(/^`([^`]+)`/);
    if (codeMatch) {
      tokens.push(
        <code
          key={key++}
          className="rounded-md bg-[var(--surface-hover)] px-1.5 py-0.5 font-mono text-[0.84em] text-[var(--text)]"
        >
          {codeMatch[1]}
        </code>
      );
      remaining = remaining.slice(codeMatch[0].length);
      continue;
    }

    // Markdown link [label](url)
    const linkMatch = remaining.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/);
    if (linkMatch) {
      tokens.push(
        <a
          key={key++}
          href={linkMatch[2]}
          target={linkMatch[2].startsWith("http") ? "_blank" : undefined}
          rel={linkMatch[2].startsWith("http") ? "noreferrer noopener" : undefined}
          className="text-[var(--brand-solid)] underline decoration-[var(--brand-solid)]/40 underline-offset-2 hover:decoration-[var(--brand-solid)]"
        >
          {linkMatch[1]}
        </a>
      );
      remaining = remaining.slice(linkMatch[0].length);
      continue;
    }

    // Bold **text**
    const boldMatch = remaining.match(/^\*\*([^*]+)\*\*/);
    if (boldMatch) {
      tokens.push(
        <strong key={key++} className="font-semibold text-[var(--text)]">
          {boldMatch[1]}
        </strong>
      );
      remaining = remaining.slice(boldMatch[0].length);
      continue;
    }

    // Italic *text*
    const italicMatch = remaining.match(/^\*([^*]+)\*/);
    if (italicMatch) {
      tokens.push(
        <em key={key++} className="italic">
          {italicMatch[1]}
        </em>
      );
      remaining = remaining.slice(italicMatch[0].length);
      continue;
    }

    // Consume until next potential markdown token
    const nextSpecial = remaining.search(/[`*[]/);
    if (nextSpecial === -1) {
      tokens.push(remaining);
      break;
    }
    if (nextSpecial === 0) {
      tokens.push(remaining[0]);
      remaining = remaining.slice(1);
    } else {
      tokens.push(remaining.slice(0, nextSpecial));
      remaining = remaining.slice(nextSpecial);
    }
  }

  return tokens;
}

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        <span className="uppercase tracking-wide">{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="notey-press inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
        >
          <span className="notey-icon-swap h-3 w-3">
            <Check
              data-state={copied ? "active" : "inactive"}
              className="h-3 w-3 text-emerald-500"
              aria-hidden="true"
            />
            <Copy
              data-state={copied ? "inactive" : "active"}
              className="h-3 w-3"
              aria-hidden="true"
            />
          </span>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="tracky-scroll overflow-x-auto p-3.5 font-mono text-[13.5px] leading-[1.6] text-[var(--text)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownPreview({
  content,
  onToggleChecklist,
}: MarkdownPreviewProps) {
  const lines = content.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push(
        <CodeBlock key={`code-${i}`} code={codeLines.join("\n")} lang={lang} />
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      blocks.push(
        <hr key={`hr-${i}`} className="my-6 border-[var(--border)]" />
      );
      i += 1;
      continue;
    }

    // Headings (Fraunces optical-size display serif)
    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        blocks.push(
          <h1
            key={`h-${i}`}
            className="font-display mt-6 mb-3 text-balance text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.02em] text-[var(--text)] first:mt-0 sm:text-[2rem]"
          >
            {renderInline(text)}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={`h-${i}`}
            className="font-display mt-6 mb-2.5 text-balance text-[1.35rem] font-semibold leading-[1.25] tracking-[-0.015em] text-[var(--text)] sm:text-[1.45rem]"
          >
            {renderInline(text)}
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3
            key={`h-${i}`}
            className="mt-5 mb-2 text-balance text-[1.1rem] font-semibold leading-[1.3] text-[var(--text)]"
          >
            {renderInline(text)}
          </h3>
        );
      } else {
        blocks.push(
          <h4
            key={`h-${i}`}
            className="mt-4 mb-1.5 text-[0.95rem] font-semibold leading-[1.35] text-[var(--text-secondary)]"
          >
            {renderInline(text)}
          </h4>
        );
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith("> ")) {
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 border-l-2 border-[var(--brand-solid)] bg-[var(--brand-soft)]/40 py-2 pl-4 pr-3 text-[15.5px] leading-[1.6] text-[var(--text-secondary)]"
        >
          {renderInline(line.trim().slice(2))}
        </blockquote>
      );
      i += 1;
      continue;
    }

    // Interactive checklist item
    const checkMatch = line.match(/^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (checkMatch) {
      const checked = checkMatch[2].toLowerCase() === "x";
      const lineIdx = i;
      blocks.push(
        <label
          key={`chk-${i}`}
          className="my-1 flex cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-1 text-[16px] leading-[1.55] transition hover:bg-[var(--surface-hover)]"
        >
          <input
            type="checkbox"
            checked={checked}
            disabled={!onToggleChecklist}
            onChange={() => onToggleChecklist?.(lineIdx)}
            className="mt-1.5 h-4 w-4 shrink-0 cursor-pointer rounded border-[var(--border-strong)] accent-[#3072e3]"
          />
          <span
            className={
              checked
                ? "text-[var(--text-muted)] line-through"
                : "text-[var(--text-secondary)]"
            }
          >
            {renderInline(checkMatch[3])}
          </span>
        </label>
      );
      i += 1;
      continue;
    }

    // Unordered list item
    const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (ulMatch) {
      blocks.push(
        <div
          key={`ul-${i}`}
          className="my-1.5 flex items-start gap-2.5 pl-2 text-[16px] leading-[1.65] text-[var(--text-secondary)]"
        >
          <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-muted)]" />
          <span className="min-w-0 break-words">{renderInline(ulMatch[1])}</span>
        </div>
      );
      i += 1;
      continue;
    }

    // Ordered list item
    const olMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (olMatch) {
      blocks.push(
        <div
          key={`ol-${i}`}
          className="my-1.5 flex items-start gap-2.5 pl-2 text-[16px] leading-[1.65] text-[var(--text-secondary)]"
        >
          <span className="tabular-nums mt-0.5 shrink-0 font-mono text-[13px] font-medium text-[var(--text-muted)]">
            {olMatch[1]}.
          </span>
          <span className="min-w-0 break-words">{renderInline(olMatch[2])}</span>
        </div>
      );
      i += 1;
      continue;
    }

    // Empty line
    if (!line.trim()) {
      blocks.push(<div key={`sp-${i}`} className="h-3" />);
      i += 1;
      continue;
    }

    // Paragraph (16px comfortable measure + text-wrap: pretty)
    blocks.push(
      <p
        key={`p-${i}`}
        className="my-2 text-pretty break-words text-[16px] leading-[1.7] text-[var(--text-secondary)]"
      >
        {renderInline(line)}
      </p>
    );
    i += 1;
  }

  if (!content.trim()) {
    return (
      <p className="text-[15px] italic text-[var(--text-muted)]">
        Nothing written yet. Switch to Edit or Split mode to start typing.
      </p>
    );
  }

  return <div className="max-w-[68ch]">{blocks}</div>;
}
