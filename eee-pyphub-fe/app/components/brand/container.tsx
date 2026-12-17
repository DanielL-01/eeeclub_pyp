import { cn } from "@/lib/utils";

/** Standard page width and side gutters (1280px, 20px phone / 48px md+). */
export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-[1280px] px-5 md:px-12", className)}>{children}</div>;
}
