"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setSession } from "@/lib/auth-client";
import { API_BASE as BASE } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Step = "email" | "otp" | "profile";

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
    } catch { /* not JSON — keep raw text */ }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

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

  const subtitle =
    step === "email"
      ? "Sign in or sign up with your NTU email."
      : step === "otp"
      ? undefined // shown inside the card description inline
      : "One last step — tell us about yourself.";

  return (
    // -mt-8 cancels the main's py-8 so we get true viewport centering
    <div className="-mt-8 flex min-h-[calc(100vh-3.5rem)] items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl">EEE PYP Hub</CardTitle>
          <CardDescription>
            {step === "otp" ? (
              <>We sent a 6-digit code to <strong className="text-foreground">{email}</strong>.</>
            ) : (
              subtitle
            )}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Email step */}
          {step === "email" && (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  ref={emailRef}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@e.ntu.edu.sg"
                  required
                  autoComplete="email"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Sending…" : "Send code →"}
              </Button>
            </form>
          )}

          {/* OTP step */}
          {step === "otp" && (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="code">Verification code</Label>
                <Input
                  id="code"
                  ref={codeRef}
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  required
                  className="text-center tracking-[0.4em] text-xl font-mono"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Verifying…" : "Verify →"}
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={() => { setStep("email"); setCode(""); setError(null); }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  ← Change email
                </button>
                <button
                  type="button"
                  onClick={() => sendCode(email)}
                  disabled={loading || countdown > 0}
                  className="text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
                >
                  {countdown > 0 ? `Resend in ${countdown}s` : "Resend code"}
                </button>
              </div>
            </form>
          )}

          {/* Profile step */}
          {step === "profile" && (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Display name</Label>
                <Input
                  id="name"
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Alice Tan"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Course</Label>
                <Select value={course} onValueChange={setCourse}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COURSES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {course === "Others" && (
                  <Input
                    type="text"
                    value={courseOther}
                    onChange={(e) => setCourseOther(e.target.value)}
                    placeholder="Specify your course"
                    required
                  />
                )}
              </div>

              <div className="space-y-2">
                <Label>Year of study</Label>
                <Select value={yearOfStudy} onValueChange={setYearOfStudy}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {YEARS.map((y) => (
                      <SelectItem key={y} value={y}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Creating account…" : "Create account →"}
              </Button>
            </form>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
