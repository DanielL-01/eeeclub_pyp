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
