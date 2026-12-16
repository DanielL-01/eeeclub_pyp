"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { ThemeToggle } from "./theme-toggle";
import { SignOutButton } from "./sign-out-button";

export function NavBar() {
  const [me, setMe] = useState<Me | undefined>(undefined);

  useEffect(() => {
    api<Me>("/me")
      .then(setMe)
      .catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
        <Link
          href="/"
          className="text-sm font-semibold tracking-tight hover:opacity-80 transition-opacity"
        >
          EEE PYP Hub
        </Link>

        {me?.is_admin && (
          <Link
            href="/admin"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Admin
          </Link>
        )}

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {me !== undefined && <SignOutButton />}
        </div>
      </div>
    </header>
  );
}
