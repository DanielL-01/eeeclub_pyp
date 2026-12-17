"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import type { Paper } from "@/lib/types";
import { Container, Eyebrow } from "@/app/components/brand";
import { CorrectionForm, type FormPaper } from "@/app/components/correction-form";
import { Skeleton } from "@/components/ui/skeleton";

export default function CorrectionsPage() {
  return (
    <>
      <header className="border-b bg-muted">
        <Container className="pb-8 pt-7">
          <Eyebrow>Corrections</Eyebrow>
          <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-heading md:text-4xl">
            Report a correction
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground md:text-base">
            Spotted a wrong answer, a typo or a missing step in a paper? Tell the EEE Club team and we&apos;ll fix it.
          </p>
        </Container>
      </header>
      <Container className="py-8 md:py-10">
        <div className="mx-auto max-w-2xl md:rounded-[18px] md:border md:bg-card md:p-8">
          <Suspense fallback={<FormSkeleton />}>
            <PrefilledForm />
          </Suspense>
        </div>
      </Container>
    </>
  );
}

/** Reads ?paper=<id>&page=<n> so links from elsewhere arrive pre-filled. */
function PrefilledForm() {
  const params = useSearchParams();
  const paperId = params.get("paper");
  const page = Number(params.get("page")) || null;
  const [paper, setPaper] = useState<FormPaper | null | undefined>(paperId ? undefined : null);

  useEffect(() => {
    if (!paperId) return;
    api<Paper>(`/papers/${encodeURIComponent(paperId)}`)
      .then((p) => setPaper(p && p.course_code ? { ...p, course_code: p.course_code } : null))
      .catch(() => setPaper(null)); // unknown id → fall back to the picker
  }, [paperId]);

  if (paper === undefined) return <FormSkeleton />;
  return <CorrectionForm initialPaper={paper} initialPage={page} />;
}

function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading form" className="space-y-5">
      <Skeleton className="h-16 w-full rounded-[14px]" />
      <Skeleton className="h-10 w-3/4 rounded-full" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}
