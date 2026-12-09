"use client";

import { Fragment, type ReactNode } from "react";

interface ProseBlock {
  type: "paragraph" | "list";
  text?: string;
  items?: string[];
}

/**
 * Renders Koach's prose safely: paragraph breaks become real paragraphs, and
 * dash/number lines become lists. Bold and italic markers are honoured, but the
 * input is never treated as HTML.
 */
export function KoachProse({
  text,
  className = "",
  lead = false,
}: {
  text: string;
  className?: string;
  lead?: boolean;
}) {
  const blocks = parseBlocks(text, lead);
  if (blocks.length === 0) return null;

  return (
    <div className={className}>
      {blocks.map((block, i) =>
        block.type === "list" ? (
          <ul key={i} className={i > 0 ? "mt-1.5 space-y-1" : "space-y-1"}>
            {(block.items ?? []).map((item, j) => (
              <li key={j} className="flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className="mt-[0.45em] h-1.5 w-1.5 shrink-0 rounded-full bg-gold"
                />
                <span className="min-w-0">{renderInline(item)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p
            key={i}
            className={`${i > 0 ? "mt-2" : ""} ${
              lead && i === 0 ? "font-semibold text-ink" : ""
            }`}
          >
            {renderInline(block.text ?? "")}
          </p>
        ),
      )}
    </div>
  );
}

function parseBlocks(text: string, splitLead: boolean): ProseBlock[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const hasExplicitParagraphs = /\n{2,}/.test(normalized);
  const blocks: ProseBlock[] = [];
  for (const chunk of normalized.split(/\n{2,}/)) {
    const lines = chunk
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const paragraphLines: string[] = [];
    const listItems: string[] = [];
    for (const line of lines) {
      const listMatch = line.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);
      if (listMatch) listItems.push(listMatch[1].trim());
      else paragraphLines.push(line);
    }

    if (paragraphLines.length > 0) {
      const paragraph = paragraphLines.join(" ");
      // Older cached reads arrive as one long paragraph. Give them a lead
      // sentence and a body so the hierarchy still reads well.
      const leadSplit =
        splitLead && !hasExplicitParagraphs
          ? paragraph.match(/^(.{30,}?[.!?])\s+(.+)$/)
          : null;
      if (leadSplit && leadSplit[2].length >= 40) {
        blocks.push({ type: "paragraph", text: leadSplit[1] });
        blocks.push({ type: "paragraph", text: leadSplit[2] });
      } else {
        blocks.push({ type: "paragraph", text: paragraph });
      }
    }
    if (listItems.length > 0) {
      blocks.push({ type: "list", items: listItems });
    }
  }
  return blocks;
}

function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g).filter(Boolean);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("__") && part.endsWith("__")) {
      return (
        <strong key={i} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
