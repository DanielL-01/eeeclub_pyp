import { cn } from "@/lib/utils";

/** Ring — line — dot. Sits after a section eyebrow and fills the remaining width. */
export function CircuitDivider({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex min-w-0 flex-1 items-center", className)}>
      <span className="size-[9px] shrink-0 rounded-full border-[1.5px] border-brand" />
      <span className="h-px flex-1 bg-border" />
      <span className="size-[5px] shrink-0 rounded-full bg-brand" />
    </div>
  );
}

/** Decorative circuit trace along the top edge of navy surfaces. */
export function CircuitTrace({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 40"
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-x-0 top-0 h-10 w-full", className)}
    >
      <path
        d="M0 20H260L280 8H620L640 20H1200"
        fill="none"
        stroke="#4D8FD6"
        strokeOpacity="0.38"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
      {[
        [260, 20],
        [280, 8],
        [620, 8],
        [640, 20],
      ].map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="3"
          fill="#0c1e3c"
          stroke="#4D8FD6"
          strokeOpacity="0.5"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
