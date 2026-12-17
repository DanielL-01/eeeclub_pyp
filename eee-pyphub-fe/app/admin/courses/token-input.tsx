"use client";

import { useId, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Chips + text box. Enter (or comma) adds, Backspace on an empty box removes the last chip.
 * `normalize` can reshape/validate a value (return null to reject it with `invalidHint`).
 */
export function TokenInput({
  id,
  values,
  onChange,
  placeholder,
  normalize = (v) => v,
  invalidHint,
  suggestions,
  renderChip,
  mono,
}: {
  id?: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  normalize?: (v: string) => string | null;
  invalidHint?: string;
  /** Shown in the browser's suggestion list as you type. */
  suggestions?: { value: string; label?: string }[];
  renderChip?: (v: string) => React.ReactNode;
  mono?: boolean;
}) {
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const listId = useId();

  function add(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const v = normalize(trimmed);
    if (v === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (!values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
    setText("");
  }

  return (
    <div>
      <div
        className={cn(
          "flex min-h-12 flex-wrap items-center gap-2 rounded-xl border bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
          invalid ? "border-destructive" : "border-input",
        )}
      >
        {values.map((v) => (
          <span key={v} className={cn("inline-flex h-8 items-center gap-1 rounded-full bg-secondary pl-3 pr-1 text-sm font-semibold text-secondary-foreground", mono && "font-mono")}>
            {renderChip ? renderChip(v) : v}
            <button
              type="button"
              onClick={() => onChange(values.filter((x) => x !== v))}
              aria-label={`Remove ${v}`}
              className="inline-flex size-6 items-center justify-center rounded-full hover:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          list={suggestions ? listId : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setInvalid(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && !text && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={() => add(text)}
          placeholder={values.length ? "Add another…" : placeholder}
          aria-invalid={invalid || undefined}
          className={cn("h-8 min-w-[10rem] flex-1 bg-transparent px-1.5 text-base outline-none placeholder:text-muted-foreground md:text-[15px]", mono && "font-mono uppercase placeholder:normal-case placeholder:font-sans")}
        />
        {suggestions && (
          <datalist id={listId}>
            {suggestions.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </datalist>
        )}
      </div>
      {invalid && invalidHint && <p className="mt-1.5 text-sm text-destructive">{invalidHint}</p>}
    </div>
  );
}
