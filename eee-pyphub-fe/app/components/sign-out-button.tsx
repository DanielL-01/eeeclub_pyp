"use client";

import { clearSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function SignOutButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={clearSession}
      className={cn(
        "rounded-lg px-2 py-2 text-[15px] font-semibold text-heading transition-colors hover:text-link",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      Sign out
    </button>
  );
}
