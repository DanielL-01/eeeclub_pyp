import { cn } from "@/lib/utils";

const SIZES = {
  sm: "rounded-[7px] px-2 py-0.5 text-xs",
  md: "rounded-lg px-[9px] py-1 text-[13px]",
  lg: "rounded-[9px] px-2.5 py-1 text-base",
} as const;

/** Mono chip for a course code, e.g. EE2101. */
export function CourseCode({
  code,
  size = "md",
  className,
}: {
  code: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center bg-secondary font-mono font-semibold leading-tight text-secondary-foreground",
        SIZES[size],
        className,
      )}
    >
      {code.toUpperCase()}
    </span>
  );
}
