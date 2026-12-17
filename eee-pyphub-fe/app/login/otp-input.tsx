"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

const LENGTH = 6;

/**
 * Six single-digit boxes backed by one string value.
 * Typing advances, Backspace on an empty box goes back, arrows move,
 * and pasting (or iOS one-time-code autofill) a 6-digit code fills every box.
 */
export function OtpInput({
  value,
  onChange,
  firstRef,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  firstRef?: React.RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? "");

  const focus = (i: number) => refs.current[Math.max(0, Math.min(LENGTH - 1, i))]?.focus();

  function setAt(i: number, d: string) {
    const next = digits.slice();
    next[i] = d;
    // Keep the value contiguous so the parent always sees "123" not "1 3".
    onChange(next.join("").slice(0, LENGTH));
  }

  function fill(from: number, raw: string) {
    const incoming = raw.replace(/\D/g, "");
    if (!incoming) return;
    const next = digits.slice();
    for (let k = 0; k < incoming.length && from + k < LENGTH; k++) next[from + k] = incoming[k]!;
    const joined = next.join("");
    onChange(joined.slice(0, LENGTH));
    focus(Math.min(from + incoming.length, LENGTH - 1));
  }

  return (
    <fieldset>
      <legend className="sr-only">6-digit verification code</legend>
      <div className="grid grid-cols-6 gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
              if (i === 0 && firstRef) firstRef.current = el;
            }}
            value={d}
            disabled={disabled}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1} of ${LENGTH}`}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw.replace(/\D/g, "").length > 1) {
                fill(i, raw); // autofill or multi-char input
                return;
              }
              const digit = raw.replace(/\D/g, "").slice(-1);
              if (!digit) return;
              setAt(i, digit);
              if (i < LENGTH - 1) focus(i + 1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace") {
                e.preventDefault();
                if (digits[i]) {
                  // Clear this box and everything after it to keep the value contiguous.
                  onChange(digits.slice(0, i).join(""));
                } else if (i > 0) {
                  onChange(digits.slice(0, i - 1).join(""));
                  focus(i - 1);
                }
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                focus(i - 1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                focus(i + 1);
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              fill(i, e.clipboardData.getData("text"));
            }}
            className={cn(
              "h-[60px] w-full min-w-0 rounded-xl border border-input bg-background text-center font-mono text-2xl font-semibold text-heading caret-brand transition-colors",
              "focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              d && "border-brand/60 bg-accent",
              "disabled:opacity-60",
            )}
          />
        ))}
      </div>
    </fieldset>
  );
}
