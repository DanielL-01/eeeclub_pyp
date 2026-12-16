"use client";

import { use, useCallback, useEffect, useState } from "react";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { api } from "@/lib/api";
import { PDFViewer } from "@/app/components/pdf-viewer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { Comment, Paper } from "@/lib/types";

/** Build a clean download filename from paper metadata. */
function buildFilename(paper: Paper): string {
  const code = (paper.course_code ?? "paper").toUpperCase().replace(/\s+/g, "");
  const type = paper.exam_type.replace(/\s+/g, "-");
  const sem = paper.semester.replace(/\s+/g, "-");
  const ay = paper.academic_year.replace("/", "-");
  return `${code}_${type}_${sem}_${ay}.pdf`;
}

/** Build a human-readable header title. */
function buildTitle(paper: Paper): string {
  const code = (paper.course_code ?? "").toUpperCase();
  return `${code} ${paper.exam_type} — ${paper.semester} ${paper.academic_year}`.trim();
}

export default function PaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("paper.pdf");
  const [paperTitle, setPaperTitle] = useState<string>("");
  const [comments, setComments] = useState<Comment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showComments, setShowComments] = useState(true);

  const loadComments = useCallback(() => {
    api<Comment[]>(`/papers/${id}/comments`)
      .then((data) => { if (data !== undefined) setComments(data); })
      .catch((e) => setError(String(e)));
  }, [id]);

  useEffect(() => {
    // Fetch view URL + paper metadata in parallel.
    api<{ view_url: string }>(`/papers/${id}/view`)
      .then((r) => { if (r) setViewUrl(r.view_url); })
      .catch((e) => setError(String(e)));

    api<Paper>(`/papers/${id}`)
      .then((p) => {
        if (p) {
          setFilename(buildFilename(p));
          setPaperTitle(buildTitle(p));
        }
      })
      .catch(() => { /* non-critical */ });

    loadComments();
  }, [id, loadComments]);

  return (
    // Escape the root layout's max-w-5xl container and fill the viewport below the sticky navbar (h-14).
    <div className="fixed inset-0 top-14 flex overflow-hidden bg-background">

      {/* ── PDF pane ─────────────────────────────────────────────────────── */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {viewUrl ? (
          <PDFViewer url={viewUrl} filename={filename} title={paperTitle} className="h-full" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm">
            {error
              ? <span className="text-destructive">{error}</span>
              : <span className="text-muted-foreground">Loading paper…</span>
            }
          </div>
        )}

        {/* Floating button to re-open the sidebar when it's hidden — bottom-right to avoid toolbar */}
        {!showComments && (
          <button
            onClick={() => setShowComments(true)}
            className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-md border bg-background/90 px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition-colors hover:bg-muted"
            title="Show comments"
          >
            <PanelRightOpen size={14} />
            Comments
            {comments.length > 0 && (
              <span className="ml-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground leading-none">
                {comments.length}
              </span>
            )}
          </button>
        )}
      </div>

      {/* ── Comments sidebar ─────────────────────────────────────────────── */}
      {showComments && (
        <div className="flex w-80 shrink-0 flex-col overflow-hidden border-l">

          {/* Sidebar header */}
          <div className="flex shrink-0 items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-semibold">
              Comments
              {comments.length > 0 && (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  ({comments.length})
                </span>
              )}
            </span>
            <button
              onClick={() => setShowComments(false)}
              className="text-muted-foreground transition-colors hover:text-foreground"
              title="Hide comments"
            >
              <PanelRightClose size={16} />
            </button>
          </div>

          {/* Scrollable body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {error && (
              <p className="text-xs text-destructive">{error}</p>
            )}

            <CommentForm paperId={id} onPosted={loadComments} />

            <div className="space-y-0.5">
              {comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No comments yet. Be the first!
                </p>
              ) : (
                comments.map((c) => (
                  <CommentNode
                    key={c.id}
                    comment={c}
                    paperId={id}
                    onChanged={loadComments}
                    depth={0}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Comment form ──────────────────────────────────────────────────────────────
function CommentForm({
  paperId,
  parentId,
  onPosted,
  onCancel,
}: {
  paperId: string;
  parentId?: string;
  onPosted: () => void;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!body.trim()) return;
    setBusy(true);
    try {
      const result = await api(`/papers/${paperId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body,
          is_anonymous: anon,
          parent_comment_id: parentId ?? null,
        }),
      });
      if (result === undefined) return; // 401 — clearSession already redirecting
      setBody("");
      setAnon(false);
      onPosted();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={parentId ? "Reply…" : "Add a comment…"}
        rows={2}
        className="text-xs resize-none"
      />
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <Checkbox
            id={`anon-${parentId ?? "root"}`}
            checked={anon}
            onCheckedChange={(v) => setAnon(Boolean(v))}
            className="h-3 w-3"
          />
          <Label
            htmlFor={`anon-${parentId ?? "root"}`}
            className="text-[11px] font-normal cursor-pointer leading-none"
          >
            Anonymous
          </Label>
        </label>
        <div className="flex items-center gap-1.5">
          {onCancel && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onCancel}
              disabled={busy}
              className="h-7 text-xs px-2.5"
            >
              Cancel
            </Button>
          )}
          <Button size="sm" onClick={submit} disabled={busy} className="h-7 text-xs px-2.5">
            {parentId ? "Reply" : "Post"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Comment node ──────────────────────────────────────────────────────────────
function CommentNode({
  comment,
  paperId,
  onChanged,
  depth,
}: {
  comment: Comment;
  paperId: string;
  onChanged: () => void;
  depth: number;
}) {
  const [replying, setReplying] = useState(false);
  const [delError, setDelError] = useState<string | null>(null);

  async function del() {
    try {
      await api(`/comments/${comment.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      setDelError(String(e instanceof Error ? e.message : e));
    }
  }

  return (
    <div
      className={depth > 0 ? "border-l-2 border-border pl-2" : ""}
      style={depth > 0 ? { marginLeft: depth * 12 } : undefined}
    >
      <div className="py-1.5 space-y-0.5">
        {delError && <p className="text-[10px] text-destructive">{delError}</p>}
        <div className="text-[10px] text-muted-foreground leading-snug">
          {comment.is_deleted
            ? "[deleted]"
            : comment.author_name ??
              (comment.is_anonymous ? "Anonymous" : "Unknown")}{" "}
          · {new Date(comment.created_at).toLocaleDateString()}
        </div>
        {!comment.is_deleted && (
          <p className="text-xs leading-snug">{comment.body}</p>
        )}
        {!comment.is_deleted && (
          <div className="flex items-center gap-2 pt-0.5">
            {depth === 0 && (
              <button
                onClick={() => setReplying((r) => !r)}
                className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
              >
                Reply
              </button>
            )}
            {comment.is_own && (
              <button
                onClick={del}
                className="text-[10px] text-destructive hover:opacity-80 transition-opacity"
              >
                Delete
              </button>
            )}
          </div>
        )}
        {replying && (
          <div className="pt-1">
            <CommentForm
              paperId={paperId}
              parentId={comment.id}
              onPosted={() => {
                setReplying(false);
                onChanged();
              }}
              onCancel={() => setReplying(false)}
            />
          </div>
        )}
      </div>
      {comment.replies.map((r) => (
        <CommentNode
          key={r.id}
          comment={r}
          paperId={paperId}
          onChanged={onChanged}
          depth={depth + 1}
        />
      ))}
    </div>
  );
}
