"use client";

import { CourseBrowser } from "@/app/components/course-browser";

/** Past Year Papers: browse courses, then open a course's papers. */
export default function PastYearPapersPage() {
  return (
    <CourseBrowser
      title="Past year papers"
      subtitle="Exam papers and student-written solutions for EEE and IEM courses, curated by EEE Club."
      outline="PYP"
      hrefFor={(c) => `/courses/${encodeURIComponent(c.code)}`}
      meta={(c) => `${c.paper_count} ${c.paper_count === 1 ? "paper" : "papers"}`}
      cta="View papers"
      emptyBody={<>EEE Club adds papers every semester. Have one we&apos;re missing? Send it in.</>}
    />
  );
}
