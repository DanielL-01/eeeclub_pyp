"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";

const tabs = [
  { label: "Dashboard", href: "/admin" },
  { label: "Upload Paper", href: "/admin/upload" },
  { label: "All Papers", href: "/admin/papers" },
] as const;

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    api<Me>("/me")
      .then((v) => setMe(v ?? null))
      .catch(() => setMe(null));
  }, []);

  if (me === undefined) {
    return (
      <p className="text-sm text-muted-foreground">Loading…</p>
    );
  }
  if (me === null || !me.is_admin) {
    return (
      <p className="text-sm text-destructive">403 — admin only.</p>
    );
  }

  return (
    <div className="space-y-6">
      {/* Tab bar */}
      <div className="border-b border-border">
        <nav className="-mb-px flex gap-0">
          {tabs.map((tab) => {
            const isActive =
              tab.href === "/admin"
                ? pathname === "/admin"
                : pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={[
                  "px-4 py-2.5 text-sm font-medium border-b-2 transition-colors",
                  isActive
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border",
                ].join(" ")}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}
