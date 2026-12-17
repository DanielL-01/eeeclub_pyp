"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Flag, Inbox, LayoutDashboard, List, ShieldAlert, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Me } from "@/lib/types";
import { Container, EmptyState, Eyebrow } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminHeaderProvider, useAdminHeader } from "./admin-header";

const tabs = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Upload paper", href: "/admin/upload", icon: Upload },
  { label: "All papers", href: "/admin/papers", icon: List },
  { label: "Courses", href: "/admin/courses", icon: BookOpen },
  { label: "Corrections", href: "/admin/corrections", icon: Flag },
  { label: "Contributions", href: "/admin/contributions", icon: Inbox },
] as const;

const HEADINGS: Record<string, { title: string; subtitle: string }> = {
  "/admin": { title: "Dashboard", subtitle: "Site overview at a glance." },
  "/admin/upload": { title: "Upload paper", subtitle: "Add a past year paper, with or without a worked solution." },
  "/admin/papers": { title: "All papers", subtitle: "Every paper in the library. Open one to check it, or delete it." },
  "/admin/courses": { title: "Courses", subtitle: "Course details, prerequisites and crash course materials shown on Course Summary." },
  "/admin/courses/new": { title: "Add a course", subtitle: "Create a course so it can have a summary and crash course materials." },
  "/admin/contributions": { title: "Contributions", subtitle: "Papers students sent in. Check each one, then publish it or reject it with a note." },
  "/admin/corrections": { title: "Corrections", subtitle: "Problems students reported in papers. Fix the paper, then mark the report resolved." },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    api<Me>("/me")
      .then((v) => setMe(v ?? null))
      .catch(() => setMe(null));
  }, []);

  if (me === undefined) {
    return (
      <div role="status" aria-label="Loading">
        <div className="border-b bg-muted">
          <Container className="pb-6 pt-7">
            <Skeleton className="h-3 w-16 bg-secondary" />
            <Skeleton className="mt-4 h-9 w-56 bg-secondary" />
            <Skeleton className="mt-3 h-4 w-72 bg-secondary" />
          </Container>
        </div>
      </div>
    );
  }

  if (me === null || !me.is_admin) {
    return (
      <Container className="py-12">
        <EmptyState
          icon={ShieldAlert}
          title="Admins only"
          action={
            <Button asChild variant="outline">
              <Link href="/">Back to courses</Link>
            </Button>
          }
        >
          This area is for EEE Club admins. If you should have access, ask an existing admin.
        </EmptyState>
      </Container>
    );
  }

  return (
    <AdminHeaderProvider>
      <AdminShell>{children}</AdminShell>
    </AdminHeaderProvider>
  );
}

function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { count, openCorrections, pendingContributions } = useAdminHeader();
  const badges: Record<string, number | undefined> = {
    "/admin/corrections": openCorrections,
    "/admin/contributions": pendingContributions,
  };
  const heading =
    HEADINGS[pathname] ??
    (pathname.startsWith("/admin/courses/")
      ? { title: `Edit ${decodeURIComponent(pathname.split("/")[3] ?? "").toUpperCase()}`, subtitle: "Details, requirements and crash courses." }
      : HEADINGS["/admin"]!);

  return (
    <>
      <header className="border-b bg-muted">
        <Container className="pt-7">
          <Eyebrow>Admin</Eyebrow>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-[34px] font-extrabold leading-tight tracking-[-0.035em] text-heading md:text-4xl">
              {heading.title}
            </h1>
            {count !== undefined && (
              <span className="rounded-full bg-secondary px-3 py-0.5 font-mono text-sm font-semibold text-secondary-foreground">
                {count}
              </span>
            )}
          </div>
          <p className="mt-2 hidden text-base text-muted-foreground sm:block">{heading.subtitle}</p>

          <nav aria-label="Admin sections" className="-mx-5 mt-5 overflow-x-auto px-5 md:mx-0 md:mt-6 md:px-0">
            <ul className="-mb-px flex gap-7">
              {tabs.map(({ label, href, icon: Icon }) => {
                const active = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <li key={href} className="shrink-0">
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-11 items-center gap-2 border-b-2 text-[15px] transition-colors md:h-12",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-muted",
                        active
                          ? "border-brand font-bold text-heading"
                          : "border-transparent font-semibold text-muted-foreground hover:text-heading",
                      )}
                    >
                      <Icon aria-hidden className="size-[18px]" />
                      {label}
                      {!!badges[href] && (
                        <span className="rounded-full bg-brand px-2 py-0.5 font-mono text-xs font-semibold leading-none text-white">
                          {badges[href]}
                          <span className="sr-only">{href === "/admin/corrections" ? " open" : " waiting"}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </Container>
      </header>

      <Container className="py-6 md:py-8">{children}</Container>
    </>
  );
}
