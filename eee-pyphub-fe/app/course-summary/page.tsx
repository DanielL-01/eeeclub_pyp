"use client";

import { CourseBrowser } from "@/app/components/course-browser";

/** Course Summary: browse courses, then open a course's summary page. */
export default function CourseSummaryListPage() {
  return (
    <CourseBrowser
      title="Course summary"
      subtitle="AU, prerequisites, topics and past crash course materials for EEE and IEM courses."
      outline="EEE"
      hrefFor={(c) => `/course-summary/${encodeURIComponent(c.code)}`}
      meta={(c) =>
        [
          c.au != null ? `${c.au} AU` : null,
          c.crash_course_count ? `${c.crash_course_count} crash ${c.crash_course_count === 1 ? "course" : "courses"}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "No summary yet"
      }
      cta="View summary"
      emptyBody="Course summaries are added by EEE Club admins."
      showSubmit={false}
    />
  );
}
