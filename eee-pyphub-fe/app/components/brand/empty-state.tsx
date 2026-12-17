import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Dashed box with an icon, a title, a short body and an optional action. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-[20px] border border-dashed border-input bg-muted px-6 py-12 text-center",
        className,
      )}
    >
      <Icon aria-hidden className="size-8 text-brand" strokeWidth={1.75} />
      <h3 className="mt-4 text-lg font-extrabold tracking-[-0.02em] text-heading sm:text-xl">
        {title}
      </h3>
      {children && (
        <div className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          {children}
        </div>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
