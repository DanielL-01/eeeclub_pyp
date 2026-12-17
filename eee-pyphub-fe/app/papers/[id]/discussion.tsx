"use client";

import { useId, useState } from "react";
import { EyeOff, MessageSquare } from "lucide-react";
import { api } from "@/lib/api";
import { initials, relativeTime } from "@/lib/papers";
import { cn } from "@/lib/utils";
import type { Comment } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

// ── Composer ──────────────────────────────────────────────────────────────────
/**
 * panel = desktop discussion panel (tall box, switch + Post under it)
 * sheet = phone bottom sheet, pinned at the bottom (switch, then input + Post)
 * reply = inline reply under a comment
 */
export function Composer({
  paperId,
  parentId,
  onPosted,
  onCancel,
  variant,
}: {
  paperId: string;
  parentId?: string;
  onPosted: () => void;
  onCancel?: () => void;
  variant: "panel" | "sheet" | "reply";
}) {
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const switchId = useId();
  const inputId = useId();

  async function submit() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api(`/papers/${paperId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body, is_anonymous: anon, parent_comment_id: parentId ?? null }),
      });
      if (result === undefined) return; // 401 — already redirecting to /login
      setBody("");
      setAnon(false);
      onPosted();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const placeholder = parentId
    ? "Write a reply…"
    : variant === "sheet"
      ? "Ask a question…"
      : "Ask a question or share a tip about this paper…";
  const label = parentId ? "Reply" : "Post";

  const anonSwitch = (
    <div className="flex items-center gap-2.5">
      <Switch id={switchId} checked={anon} onCheckedChange={setAnon} />
      <label htmlFor={switchId} className="cursor-pointer select-none text-sm font-semibold text-foreground/85">
        Post anonymously
      </label>
    </div>
  );

  const errorBox = error && (
    <p role="alert" className="rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">
      {error}
    </p>
  );

  if (variant === "sheet") {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {errorBox}
        {anonSwitch}
        <div className="flex items-end gap-2">
          <label htmlFor={inputId} className="sr-only">
            {placeholder}
          </label>
          <Textarea
            id={inputId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={placeholder}
            rows={1}
            className="min-h-12 resize-none rounded-xl py-3 text-base md:text-base"
          />
          <Button type="submit" disabled={busy || !body.trim()} className="h-12 shrink-0 px-5">
            {busy ? "Posting…" : label}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        {placeholder}
      </label>
      <Textarea
        id={inputId}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={placeholder}
        className={cn(
          "resize-none rounded-xl text-[15px] leading-relaxed md:text-[15px]",
          variant === "panel" ? "h-[92px]" : "min-h-[72px]",
        )}
      />
      {errorBox}
      <div className="flex items-center justify-between gap-3">
        {anonSwitch}
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel} disabled={busy} className="h-10">
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={busy || !body.trim()} className="h-10 px-5">
            {busy ? "Posting…" : label}
          </Button>
        </div>
      </div>
    </form>
  );
}

// ── Thread ────────────────────────────────────────────────────────────────────
export function CommentThread({
  comments,
  paperId,
  onChanged,
}: {
  comments: Comment[];
  paperId: string;
  onChanged: () => void;
}) {
  if (comments.length === 0) {
    return (
      <div className="flex flex-col items-center px-4 py-10 text-center">
        <MessageSquare aria-hidden className="size-7 text-brand" strokeWidth={1.75} />
        <p className="mt-3 text-[15px] font-bold text-heading">No questions yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Be the first to ask about this paper.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-5">
      {comments.map((c) => (
        <CommentNode key={c.id} comment={c} paperId={paperId} onChanged={onChanged} depth={0} />
      ))}
    </ul>
  );
}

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
  const [deleting, setDeleting] = useState(false);

  async function del() {
    setDeleting(true);
    setDelError(null);
    try {
      await api(`/comments/${comment.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      setDelError(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  }

  const name = comment.is_deleted
    ? "Deleted comment"
    : comment.author_name ?? (comment.is_anonymous ? "Anonymous" : "Unknown");
  const isReply = depth > 0;
  const showAnonIcon = !comment.is_deleted && comment.is_anonymous && !comment.author_name;

  return (
    <li>
      <div className="flex gap-3">
        <span
          aria-hidden
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full text-xs font-bold",
            isReply ? "size-[30px]" : "size-[34px]",
            showAnonIcon || comment.is_deleted
              ? "bg-muted text-muted-foreground ring-1 ring-border"
              : "bg-secondary text-secondary-foreground",
          )}
        >
          {showAnonIcon ? <EyeOff className="size-3.5" /> : comment.is_deleted ? "" : initials(name)}
        </span>

        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span
              className={cn(
                "text-sm font-bold",
                comment.is_deleted ? "font-semibold italic text-muted-foreground" : "text-heading",
              )}
            >
              {name}
            </span>
            {comment.is_own && !comment.is_deleted && (
              <span className="rounded-full bg-secondary px-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-secondary-foreground">
                You
              </span>
            )}
            <time dateTime={comment.created_at} className="text-xs text-muted-foreground">
              {relativeTime(comment.created_at)}
            </time>
          </p>

          {!comment.is_deleted && (
            <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-[1.55] text-foreground/85 md:text-sm">
              {comment.body}
            </p>
          )}

          {delError && (
            <p role="alert" className="mt-1 text-sm text-destructive">
              {delError}
            </p>
          )}

          {!comment.is_deleted && (depth === 0 || comment.is_own) && (
            <div className="-ml-1.5 mt-1 flex items-center gap-1">
              {depth === 0 && (
                <button
                  type="button"
                  onClick={() => setReplying((r) => !r)}
                  aria-expanded={replying}
                  className="min-h-9 rounded-md px-1.5 text-[13px] font-semibold text-link transition-colors hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Reply
                </button>
              )}
              {comment.is_own && (
                <button
                  type="button"
                  onClick={del}
                  disabled={deleting}
                  className="min-h-9 rounded-md px-1.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              )}
            </div>
          )}

          {replying && (
            <div className="mt-2">
              <Composer
                variant="reply"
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
      </div>

      {comment.replies.length > 0 && (
        <ul className="ml-4 mt-4 space-y-4 border-l-2 border-border pl-3.5">
          {comment.replies.map((r) => (
            <CommentNode key={r.id} comment={r} paperId={paperId} onChanged={onChanged} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
