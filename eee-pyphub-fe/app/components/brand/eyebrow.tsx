import { cn } from "@/lib/utils";

/** Mono uppercase label with a small brand square, e.g. "■ EEE CLUB ACADEMICS". */
export function Eyebrow({
  children,
  className,
  tone = "default",
  as: Tag = "p",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  /** "onDark" for navy surfaces (banner, login panel). */
  tone?: "default" | "onDark";
  /** Element to render — use a heading when the eyebrow labels a section. */
  as?: "p" | "span" | "h2" | "h3" | "div";
  id?: string;
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "flex items-center gap-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] sm:text-xs",
        tone === "onDark" ? "text-banner-muted" : "text-link",
        className,
      )}
    >
      <span aria-hidden className="size-[7px] shrink-0 bg-brand" />
      {children}
    </Tag>
  );
}
