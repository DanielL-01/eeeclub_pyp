export interface Me {
  id: string;
  email: string;
  name: string;
  is_admin: boolean;
  course: string | null;
  year_of_study: string | null;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  paper_count: number;
  au: number | null;
  has_summary: boolean;
  crash_course_count: number;
  /** Starred by the signed-in user. */
  pinned: boolean;
}

export interface Tag {
  id: string;
  name: string;
}

export interface Paper {
  id: string;
  course_id: string;
  course_code: string | null;
  academic_year: string;
  semester: string;
  exam_type: string;
  title: string | null;
  solved_by: string | null;
  file_size: number;
  uploaded_at: string;
  tags: Tag[];
}

export interface AdminPaper extends Paper {
  course_code: string;
}

export interface AdminStats {
  total_students: number;
  total_courses: number;
  total_papers: number;
  total_comments: number;
  open_corrections: number;
  pending_contributions: number;
}

export interface Comment {
  id: string;
  parent_comment_id: string | null;
  body: string;
  is_anonymous: boolean;
  is_deleted: boolean;
  author_name: string | null;
  is_own: boolean;
  created_at: string;
  replies: Comment[];
}

export type IssueType = "wrong_answer" | "typo" | "missing_step" | "unclear" | "page_issue" | "other";
export type CorrectionStatus = "open" | "resolved";

export interface AdminCorrection {
  id: string;
  paper_id: string;
  course_code: string;
  academic_year: string;
  semester: string;
  exam_type: string;
  paper_title: string | null;
  issue_type: IssueType;
  page: number | null;
  question: string | null;
  description: string;
  suggested_fix: string | null;
  has_attachment: boolean;
  is_anonymous: boolean;
  reporter_name: string | null;
  reporter_email: string | null;
  status: CorrectionStatus;
  created_at: string;
  resolved_at: string | null;
}

export type ContributionStatus = "pending" | "approved" | "rejected";

export interface MyContribution {
  id: string;
  course_code: string;
  academic_year: string;
  semester: string;
  exam_type: string;
  has_solution: boolean;
  status: ContributionStatus;
  review_note: string | null;
  paper_id: string | null;
  created_at: string;
}

export interface AdminContribution extends MyContribution {
  course_title: string;
  credit_name: string | null;
  notes: string | null;
  file_size: number;
  submitter_name: string;
  submitter_email: string;
  reviewed_at: string | null;
}

export interface CourseRelation {
  code: string;
  title: string | null;
  exists: boolean;
}

export type MaterialKind = "pdf" | "recording" | "link";

export interface CrashMaterial {
  id: string;
  kind: MaterialKind;
  title: string;
  url: string | null;
  file_size: number | null;
}

export interface CrashCourse {
  id: string;
  title: string;
  academic_year: string | null;
  semester: string | null;
  held_on: string | null;
  presenter: string | null;
  materials: CrashMaterial[];
}

export interface CourseDetail {
  id: string;
  code: string;
  title: string;
  au: number | null;
  description: string | null;
  topics: string[];
  assessment: string | null;
  semesters_offered: string[];
  prereq_note: string | null;
  prerequisites: CourseRelation[];
  corequisites: CourseRelation[];
  exclusives: CourseRelation[];
  /** Courses that list this one as a prerequisite. */
  required_for: CourseRelation[];
  pinned: boolean;
  paper_count: number;
  crash_courses: CrashCourse[];
}
