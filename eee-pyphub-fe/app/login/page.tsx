"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, FileText, MessageSquare } from "lucide-react";
import { setSession } from "@/lib/auth-client";
import { API_BASE as BASE } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CircuitTrace, Eyebrow } from "@/app/components/brand";
import { ThemeToggle } from "@/app/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { OtpInput } from "./otp-input";

type Step = "email" | "otp" | "profile";
const STEP_NUMBER: Record<Step, number> = { email: 1, otp: 2, profile: 3 };

const COURSES = ["EEE", "IEM", "Others"] as const;
const YEARS = ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5+"] as const;

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    let detail = text;
    try {
      const json = JSON.parse(text);
      detail = (typeof json.detail === "string" ? json.detail : null) ?? text;
    } catch {
      /* not JSON — keep raw text */
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const primaryGlow = "shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)]";
const toggleItem =
  "h-11 rounded-xl border border-input bg-background px-3 text-[15px] font-semibold text-heading hover:bg-accent hover:text-heading data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);

  const [registrationToken, setRegistrationToken] = useState("");
  const [name, setName] = useState("");
  const [course, setCourse] = useState<string>("EEE");
  const [courseOther, setCourseOther] = useState("");
  const [yearOfStudy, setYearOfStudy] = useState("Year 1");

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!resendAt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining === 0) setResendAt(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [resendAt]);

  useEffect(() => {
    if (step === "email") emailRef.current?.focus();
    if (step === "otp") codeRef.current?.focus();
    if (step === "profile") nameRef.current?.focus();
  }, [step]);

  async function sendCode(emailToSend: string) {
    setLoading(true);
    setError(null);
    try {
      await post("/auth/otp/request", { email: emailToSend });
      setResendAt(Date.now() + 60_000);
      setStep("otp");
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    await sendCode(email);
  }

  async function handleOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      setError("Enter all 6 digits of the code.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await post<{
        is_new_user: boolean;
        token?: string;
        registration_token?: string;
      }>("/auth/otp/verify", { email, code });

      if (!res.is_new_user && res.token) {
        setSession(res.token);
        router.replace("/");
      } else if (res.is_new_user && res.registration_token) {
        setRegistrationToken(res.registration_token);
        setStep("profile");
      } else {
        setError("Unexpected server response. Please try again.");
      }
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setLoading(false);
    }
  }

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const finalCourse = course === "Others" ? courseOther.trim() : course;
    if (!finalCourse) {
      setError("Please specify your course.");
      setLoading(false);
      return;
    }
    try {
      const res = await post<{ token: string }>("/auth/register", {
        registration_token: registrationToken,
        name: name.trim(),
        course: finalCourse,
        year_of_study: yearOfStudy,
      });
      setSession(res.token);
      router.replace("/");
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setLoading(false);
    }
  }

  const n = STEP_NUMBER[step];

  return (
    <div className="grid min-h-dvh lg:grid-cols-[640px_1fr]">
      {/* ── Desktop brand panel ─────────────────────────────────────────── */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-banner bg-eng-grid px-16 py-12 text-banner-foreground lg:flex">
        <CircuitTrace />
        <div className="relative flex items-center gap-3.5">
          <Image
            src="/eee-club-logo.png"
            alt="EEE Club logo"
            width={52}
            height={52}
            priority
            className="size-[52px] rounded-full ring-2 ring-white/80"
          />
          <div className="leading-tight">
            <p className="text-[17px] font-extrabold text-white">EEE Club</p>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-banner-muted">PYP Hub</p>
          </div>
        </div>

        <div className="relative">
          <Eyebrow tone="onDark">EEE Club Academics</Eyebrow>
          <h1 className="mt-5 text-[54px] font-extrabold leading-[1.04] tracking-[-0.035em] text-white">
            Past year papers, solved together.
          </h1>
          <p className="mt-5 max-w-[470px] text-[17px] leading-relaxed text-banner-muted">
            Exam papers and student-written solutions for NTU EEE and IEM courses, with a discussion
            thread on every paper.
          </p>
          <ul className="mt-9 space-y-4">
            {[
              { icon: BookOpen, text: "Browse papers by course and year" },
              { icon: FileText, text: "Read them in your browser, on any device" },
              { icon: MessageSquare, text: "Ask questions on any paper, anonymously if you like" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3.5 text-[15px] text-white/90">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-brand/35 bg-brand/15 text-[#9cc5f2]">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative font-mono text-[11px] uppercase tracking-[0.16em] text-banner-muted/80">
          NTU Students&apos; EEE Club · Since 1982
        </p>
      </aside>

      {/* ── Form side ──────────────────────────────────────────────────── */}
      <div className="relative flex flex-col">
        {/* Phone header */}
        <header className="relative overflow-hidden bg-banner bg-eng-grid px-5 pb-8 pt-6 text-banner-foreground lg:hidden">
          <CircuitTrace />
          <div className="relative flex items-center gap-3">
            <Image
              src="/eee-club-logo.png"
              alt="EEE Club logo"
              width={44}
              height={44}
              priority
              className="size-11 rounded-full ring-2 ring-white/80"
            />
            <div className="leading-tight">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-banner-muted">EEE Club</p>
              <p className="text-[19px] font-extrabold text-white">PYP Hub</p>
            </div>
          </div>
          <p className="relative mt-5 max-w-sm text-[15px] leading-relaxed text-banner-muted">
            Past year papers and student-written solutions for NTU EEE and IEM courses.
          </p>
        </header>

        <div className="absolute right-4 top-4 z-10 lg:right-6 lg:top-6">
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-start justify-center px-5 py-10 lg:items-center lg:py-16">
          <div className="w-full max-w-[420px]">
            {/* Progress */}
            <div className="flex gap-1.5" aria-hidden>
              {[1, 2, 3].map((i) => (
                <span key={i} className={cn("h-1 flex-1 rounded-full", i <= n ? "bg-brand" : "bg-border")} />
              ))}
            </div>
            <p className="mt-5 font-mono text-xs font-medium uppercase tracking-[0.18em] text-link">
              Step {n} of 3
            </p>

            {step === "email" && (
              <form onSubmit={handleEmailSubmit} className="mt-2" noValidate>
                <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-heading sm:text-[32px]">
                  Sign in with your NTU email
                </h2>
                <p className="mt-2 text-base text-muted-foreground">
                  We&apos;ll email you a 6-digit code. No password needed.
                </p>
                <div className="mt-7 space-y-2">
                  <Label htmlFor="email" className="text-sm font-semibold text-heading">
                    NTU email
                  </Label>
                  <Input
                    ref={emailRef}
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="student@e.ntu.edu.sg"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-[52px] text-base md:text-base"
                  />
                </div>
                <ErrorBox error={error} />
                <Button type="submit" disabled={loading || !email.trim()} className={cn("mt-5 h-[52px] w-full text-base", primaryGlow)}>
                  {loading ? "Sending…" : (<>Send code <ArrowRight /></>)}
                </Button>
                <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
                  Only @e.ntu.edu.sg addresses can sign in. First time here? Signing in creates your account.
                </p>
              </form>
            )}

            {step === "otp" && (
              <form onSubmit={handleOtpSubmit} className="mt-2" noValidate>
                <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-heading sm:text-[32px]">
                  Check your inbox
                </h2>
                <p className="mt-2 break-words text-base text-muted-foreground">
                  We sent a 6-digit code to <span className="font-semibold text-heading">{email}</span>.
                </p>
                <div className="mt-7">
                  <OtpInput value={code} onChange={setCode} firstRef={codeRef} disabled={loading} />
                </div>
                <ErrorBox error={error} />
                <Button type="submit" disabled={loading || code.length !== 6} className={cn("mt-5 h-[52px] w-full text-base", primaryGlow)}>
                  {loading ? "Verifying…" : (<>Verify <ArrowRight /></>)}
                </Button>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                  {countdown > 0 ? (
                    <span className="py-2 text-muted-foreground" aria-live="polite">
                      Resend code in <span className="font-mono">{countdown}s</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendCode(email)}
                      disabled={loading}
                      className="min-h-11 rounded-md font-semibold text-link hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      Resend code
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError(null);
                    }}
                    className="min-h-11 rounded-md font-semibold text-link hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Use a different email
                  </button>
                </div>
              </form>
            )}

            {step === "profile" && (
              <form onSubmit={handleProfileSubmit} className="mt-2" noValidate>
                <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-heading sm:text-[32px]">
                  Set up your profile
                </h2>
                <p className="mt-2 text-base text-muted-foreground">
                  Your name shows on your comments unless you post anonymously.
                </p>

                <div className="mt-7 space-y-2">
                  <Label htmlFor="name" className="text-sm font-semibold text-heading">
                    Display name
                  </Label>
                  <Input
                    ref={nameRef}
                    id="name"
                    autoComplete="name"
                    placeholder="e.g. Alice Tan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="h-[52px] text-base md:text-base"
                  />
                </div>

                <fieldset className="mt-6 space-y-2">
                  <legend className="mb-2 text-sm font-semibold text-heading">Course</legend>
                  <ToggleGroup
                    type="single"
                    value={course}
                    onValueChange={(v) => v && setCourse(v)}
                    className="grid grid-cols-3 gap-2"
                  >
                    {COURSES.map((c) => (
                      <ToggleGroupItem key={c} value={c} className={toggleItem}>
                        {c}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  {course === "Others" && (
                    <Input
                      aria-label="Your course"
                      placeholder="Specify your course"
                      value={courseOther}
                      onChange={(e) => setCourseOther(e.target.value)}
                      className="mt-2 h-12 text-base md:text-base"
                    />
                  )}
                </fieldset>

                <fieldset className="mt-6">
                  <legend className="mb-2 text-sm font-semibold text-heading">Year of study</legend>
                  <ToggleGroup
                    type="single"
                    value={yearOfStudy}
                    onValueChange={(v) => v && setYearOfStudy(v)}
                    className="flex flex-wrap justify-start gap-2"
                  >
                    {YEARS.map((y) => (
                      <ToggleGroupItem key={y} value={y} className={cn(toggleItem, "px-4")}>
                        {y}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </fieldset>

                <ErrorBox error={error} />
                <Button type="submit" disabled={loading || !name.trim()} className={cn("mt-7 h-[52px] w-full text-base", primaryGlow)}>
                  {loading ? "Saving…" : (<>Start browsing <ArrowRight /></>)}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive">
      {error}
    </p>
  );
}
