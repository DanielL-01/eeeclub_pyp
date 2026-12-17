import { cn } from "@/lib/utils";
import { Eyebrow } from "./eyebrow";

/**
 * Full-bleed muted band at the top of a page: eyebrow, H1 (optional count chip),
 * subtitle, and an optional tabs slot that sits on the band's bottom border.
 */
export function PageHeader({
  eyebrow,
  title,
  count,
  subtitle,
  tabs,
  children,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  count?: number;
  subtitle?: React.ReactNode;
  /** Rendered flush with the bottom border (e.g. admin tabs). */
  tabs?: React.ReactNode;
  /** Extra content under the subtitle (e.g. breadcrumbs above, meta lines). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("border-b bg-muted", className)}>
      <div className={cn("mx-auto max-w-[1280px] px-5 pt-7 md:px-12", tabs ? "pb-0" : "pb-8")}>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <div className={cn("flex flex-wrap items-center gap-3", eyebrow && "mt-3")}>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-heading md:text-4xl">
            {title}
          </h1>
          {count !== undefined && (
            <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-sm font-semibold text-secondary-foreground">
              {count}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground md:text-base">
            {subtitle}
          </p>
        )}
        {children}
        {tabs && <div className="mt-6">{tabs}</div>}
      </div>
    </header>
  );
}
