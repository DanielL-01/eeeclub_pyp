"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, Menu } from "lucide-react";
import { api } from "@/lib/api";
import { clearSession } from "@/lib/auth-client";
import { initials } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { Me } from "@/lib/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "./theme-toggle";
import { SignOutButton } from "./sign-out-button";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

type Section = "pyp" | "summary" | "corrections" | "contribute" | "admin";

/** Which section the current path belongs to. */
function sectionOf(pathname: string): Section | null {
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/corrections")) return "corrections";
  if (pathname.startsWith("/contribute")) return "contribute";
  if (pathname.startsWith("/course-summary") || pathname.startsWith("/materials")) return "summary";
  if (pathname === "/" || pathname.startsWith("/courses") || pathname.startsWith("/papers")) return "pyp";
  return null;
}

/** Grouped under the "Resources" menu. */
const RESOURCES = [
  { key: "pyp" as const, label: "Past Year Papers", href: "/", hint: "Exam papers and worked solutions" },
  { key: "summary" as const, label: "Course Summary", href: "/course-summary", hint: "AU, prerequisites and crash courses" },
];

export function NavBar() {
  const pathname = usePathname();
  const isLogin = pathname.startsWith("/login");
  const [me, setMe] = useState<Me | undefined>(undefined);

  useEffect(() => {
    if (isLogin) return; // no session yet; the login page has its own branding
    api<Me>("/me")
      .then(setMe)
      .catch(() => {});
  }, [isLogin]);

  if (isLogin) return null;

  const section = sectionOf(pathname);
  const inResources = section === "pyp" || section === "summary";
  const links = [
    { key: "corrections" as const, label: "Report a correction", href: "/corrections" },
    { key: "contribute" as const, label: "Contribute", href: "/contribute" },
    ...(me?.is_admin ? [{ key: "admin" as const, label: "Admin", href: "/admin" }] : []),
  ];

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85",
        // The paper and material viewers have their own phone top bar (back / title / download).
        (pathname.startsWith("/papers") || pathname.startsWith("/materials")) && "max-md:hidden",
      )}
    >
      <div className="mx-auto flex h-[60px] max-w-[1280px] items-center gap-4 px-5 md:h-16 md:px-12 lg:gap-8">
        {/* Logo + wordmark */}
        <Link href="/" className={cn("flex shrink-0 items-center gap-3 rounded-lg", focusRing)}>
          <Image
            src="/eee-club-logo.png"
            alt="EEE Club logo"
            width={38}
            height={38}
            priority
            className="size-[34px] rounded-full dark:ring-2 dark:ring-white/85 md:size-[38px]"
          />
          <span className="flex flex-col leading-none">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-link">
              EEE Club
            </span>
            <span className="mt-1 text-[17px] font-extrabold tracking-[-0.02em] text-heading">
              PYP Hub
            </span>
          </span>
        </Link>

        {/* Desktop links */}
        <nav aria-label="Main" className="hidden h-full items-stretch lg:flex">
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-4 text-[15px] transition-colors xl:px-6",
                focusRing,
                inResources
                  ? "border-brand font-bold text-heading"
                  : "border-transparent font-semibold text-muted-foreground hover:text-heading",
              )}
            >
              Resources
              <ChevronDown aria-hidden className="size-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72 p-1.5">
              {RESOURCES.map((r) => (
                <DropdownMenuItem key={r.key} asChild className="cursor-pointer rounded-lg px-3 py-2.5">
                  <Link href={r.href} aria-current={section === r.key ? "page" : undefined} className="flex flex-col items-start gap-0.5">
                    <span className={cn("text-[15px] text-heading", section === r.key ? "font-bold" : "font-semibold")}>
                      {r.label}
                    </span>
                    <span className="text-[13px] text-muted-foreground">{r.hint}</span>
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {links.map((l) => {
            const active = section === l.key;
            return (
              <Link
                key={l.key}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex items-center whitespace-nowrap border-b-2 px-4 text-[15px] transition-colors xl:px-6",
                  focusRing,
                  active
                    ? "border-brand font-bold text-heading"
                    : "border-transparent font-semibold text-muted-foreground hover:text-heading",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />

          {/* Desktop: avatar + sign out */}
          {me !== undefined && (
            <div className="hidden items-center gap-4 lg:flex">
              <span
                aria-hidden
                title={me.name}
                className="inline-flex size-9 items-center justify-center rounded-full bg-secondary text-sm font-bold text-secondary-foreground"
              >
                {initials(me.name)}
              </span>
              <SignOutButton />
            </div>
          )}

          {/* Phone: menu */}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Open menu"
              className={cn(
                "inline-flex size-11 items-center justify-center rounded-xl border bg-background text-heading transition-colors hover:bg-accent lg:hidden",
                focusRing,
              )}
            >
              <Menu className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {me && (
                <>
                  <DropdownMenuLabel className="flex items-center gap-3 py-2">
                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-secondary text-sm font-bold text-secondary-foreground">
                      {initials(me.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-heading">{me.name}</span>
                      <span className="block truncate text-xs font-normal text-muted-foreground">
                        {me.email}
                      </span>
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuLabel className="pb-1 pt-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-link">
                Resources
              </DropdownMenuLabel>
              {RESOURCES.map((r) => (
                <DropdownMenuItem key={r.key} asChild className="min-h-11 text-[15px]">
                  <Link
                    href={r.href}
                    aria-current={section === r.key ? "page" : undefined}
                    className={cn(section === r.key ? "font-bold text-heading" : "font-semibold")}
                  >
                    {r.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {links.map((l) => (
                <DropdownMenuItem key={l.key} asChild className="min-h-11 text-[15px]">
                  <Link
                    href={l.href}
                    aria-current={section === l.key ? "page" : undefined}
                    className={cn(section === l.key ? "font-bold text-heading" : "font-semibold")}
                  >
                    {l.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              {me !== undefined && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={clearSession}
                    className="min-h-11 text-[15px] font-semibold"
                  >
                    Sign out
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
