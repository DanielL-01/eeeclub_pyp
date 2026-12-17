"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { FileText, Link2, Pencil, PlayCircle, Plus, Presentation, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { compressPDF } from "@/lib/compress-pdf";
import { formatSize, shortAY } from "@/lib/papers";
import { ACADEMIC_YEARS, COMPRESS_THRESHOLD, RAW_MAX_BYTES, SEMESTERS, putWithProgress } from "@/lib/upload";
import { cn } from "@/lib/utils";
import type { CrashCourse, MaterialKind } from "@/lib/types";
import { EmptyState } from "@/app/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const NONE = "__none__";
const segItem =
  "h-full flex-1 gap-1.5 rounded-[10px] px-2 text-sm font-semibold text-muted-foreground hover:bg-transparent hover:text-heading data-[state=on]:bg-card data-[state=on]:text-heading data-[state=on]:shadow-[0_1px_3px_rgba(12,30,60,0.12)] dark:data-[state=on]:bg-accent";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function CrashManager({
  code,
  sessions,
  onChanged,
}: {
  code: string;
  sessions: CrashCourse[];
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);

  return (
    <div>
      {sessions.length === 0 && !adding && (
        <EmptyState icon={Presentation} title="No crash courses yet" className="py-10">
          Add a session, then attach its slides, recording and any other links.
        </EmptyState>
      )}

      <ul className="space-y-4">
        {sessions.map((s) => (
          <SessionEditor key={s.id} s={s} onChanged={onChanged} />
        ))}
      </ul>

      {adding ? (
        <div className="mt-4 rounded-2xl border border-brand/50 bg-card p-5">
          <h3 className="text-base font-extrabold text-heading">New crash course</h3>
          <SessionForm
            submitLabel="Add crash course"
            onCancel={() => setAdding(false)}
            onSubmit={async (body) => {
              await api(`/admin/courses/${encodeURIComponent(code)}/crash-courses`, { method: "POST", body: JSON.stringify(body) });
              toast.success("Crash course added", { description: "Now add its materials." });
              setAdding(false);
              onChanged();
            }}
          />
        </div>
      ) : (
        <Button variant="outline" onClick={() => setAdding(true)} className="mt-4 h-11">
          <Plus /> Add crash course
        </Button>
      )}
    </div>
  );
}

type SessionBody = {
  title: string;
  academic_year: string | null;
  semester: string | null;
  held_on: string | null;
  presenter: string | null;
};

function SessionForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: CrashCourse;
  submitLabel: string;
  onSubmit: (b: SessionBody) => Promise<void>;
  onCancel: () => void;
}) {
  const ids = { title: useId(), date: useId(), presenter: useId() };
  const [title, setTitle] = useState(initial?.title ?? "Final exam crash course");
  const [ay, setAy] = useState(initial?.academic_year ?? NONE);
  const [sem, setSem] = useState(initial?.semester ?? NONE);
  const [date, setDate] = useState(initial?.held_on ?? "");
  const [presenter, setPresenter] = useState(initial?.presenter ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Give the session a title.");
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        academic_year: ay === NONE ? null : ay,
        semester: sem === NONE ? null : sem,
        held_on: date || null,
        presenter: presenter.trim() || null,
      });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor={ids.title} className="text-sm font-bold text-heading">
          Title
        </Label>
        <Input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} className="h-11" placeholder="e.g. Final exam crash course" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <p className="text-sm font-bold text-heading" id={`${ids.title}-ay`}>
            Academic year
          </p>
          <Select value={ay} onValueChange={setAy}>
            <SelectTrigger aria-labelledby={`${ids.title}-ay`} className="h-11 font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Not set</SelectItem>
              {ACADEMIC_YEARS.map((y) => (
                <SelectItem key={y} value={y} className="font-mono">
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-bold text-heading" id={`${ids.title}-sem`}>
            Semester
          </p>
          <Select value={sem} onValueChange={setSem}>
            <SelectTrigger aria-labelledby={`${ids.title}-sem`} className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Not set</SelectItem>
              {SEMESTERS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={ids.date} className="text-sm font-bold text-heading">
            Date <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor={ids.presenter} className="text-sm font-bold text-heading">
            Presenter <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id={ids.presenter} value={presenter} onChange={(e) => setPresenter(e.target.value)} maxLength={255} className="h-11" placeholder="e.g. Kelson C." />
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy} className="h-10">
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className="h-10">
          {busy ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function SessionEditor({ s, onChanged }: { s: CrashCourse; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  async function del() {
    setBusy(true);
    try {
      await api(`/admin/crash-courses/${s.id}`, { method: "DELETE" });
      toast.success("Crash course deleted");
      onChanged();
    } catch (e) {
      toast.error("Delete failed", { description: errMsg(e) });
      setBusy(false);
    }
  }

  async function delMaterial(id: string) {
    try {
      await api(`/admin/crash-materials/${id}`, { method: "DELETE" });
      toast.success("Material removed");
      onChanged();
    } catch (e) {
      toast.error("Couldn't remove it", { description: errMsg(e) });
    }
  }

  const meta = [s.academic_year ? `AY ${shortAY(s.academic_year)}` : null, s.semester, s.held_on, s.presenter ? `by ${s.presenter}` : null].filter(Boolean);

  return (
    <li className={cn("rounded-2xl border bg-card p-5", confirmDelete && "border-destructive bg-destructive-soft")}>
      {editing ? (
        <>
          <h3 className="text-base font-extrabold text-heading">Edit crash course</h3>
          <SessionForm
            initial={s}
            submitLabel="Save changes"
            onCancel={() => setEditing(false)}
            onSubmit={async (body) => {
              await api(`/admin/crash-courses/${s.id}`, { method: "PUT", body: JSON.stringify(body) });
              toast.success("Saved");
              setEditing(false);
              onChanged();
            }}
          />
        </>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[17px] font-extrabold tracking-[-0.01em] text-heading">{s.title}</h3>
            {meta.length > 0 && <p className="mt-0.5 font-mono text-[13px] text-muted-foreground">{meta.join(" · ")}</p>}
          </div>
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-heading">Delete it and all its materials?</span>
              <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={busy} className="h-9">
                Cancel
              </Button>
              <Button variant="destructive" onClick={del} disabled={busy} className="h-9">
                {busy ? "Deleting…" : "Delete"}
              </Button>
            </div>
          ) : (
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" onClick={() => setEditing(true)} aria-label={`Edit ${s.title}`}>
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete ${s.title}`}
                className="text-destructive hover:bg-destructive-soft hover:text-destructive"
              >
                <Trash2 />
              </Button>
            </div>
          )}
        </div>
      )}

      {s.materials.length > 0 && (
        <ul className="mt-4 divide-y overflow-hidden rounded-xl border">
          {s.materials.map((m) => {
            const Icon = m.kind === "pdf" ? FileText : m.kind === "recording" ? PlayCircle : Link2;
            return (
              <li key={m.id} className="flex items-center gap-3 bg-background px-3.5 py-2.5">
                <Icon aria-hidden className="size-[18px] shrink-0 text-brand" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-heading">{m.title}</span>
                  <span className="block truncate font-mono text-xs text-muted-foreground">
                    {m.kind === "pdf" ? `PDF · ${formatSize(m.file_size ?? 0)}` : m.url}
                  </span>
                </span>
                {m.kind === "pdf" ? (
                  <Link href={`/materials/${m.id}`} className="shrink-0 text-sm font-bold text-link hover:text-heading">
                    View
                  </Link>
                ) : (
                  <a href={m.url ?? "#"} target="_blank" rel="noopener noreferrer" className="shrink-0 text-sm font-bold text-link hover:text-heading">
                    Open
                  </a>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => delMaterial(m.id)}
                  aria-label={`Remove ${m.title}`}
                  className="size-9 shrink-0 text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <AddMaterial sessionId={s.id} onAdded={onChanged} />
    </li>
  );
}

function AddMaterial({ sessionId, onAdded }: { sessionId: string; onAdded: () => void }) {
  const ids = { title: useId(), url: useId(), file: useId() };
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<MaterialKind>("pdf");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setTitle("");
    setUrl("");
    setFile(null);
    setProgress(null);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Give it a title, e.g. 'Slides'.");
    try {
      if (kind === "pdf") {
        if (!file) return setError("Choose a PDF.");
        let up: File = file;
        if (file.size > COMPRESS_THRESHOLD) {
          setProgress({ label: "Compressing…", pct: 0 });
          try {
            up = await compressPDF(file, (msg) => {
              const m = /page (\d+) \/ (\d+)/.exec(msg);
              setProgress({ label: msg, pct: m ? (Number(m[1]) / Number(m[2])) * 100 : 100 });
            });
          } catch {
            toast.warning("Compression failed, uploading the original file.");
          }
        }
        setProgress({ label: "Uploading…", pct: 0 });
        const pre = await api<{ upload_url: string; r2_key: string }>("/admin/crash-materials/presign", {
          method: "POST",
          body: JSON.stringify({ filename: up.name, file_size: up.size }),
        });
        if (!pre) return;
        await putWithProgress(pre.upload_url, up, (l, t) => setProgress({ label: "Uploading…", pct: (l / t) * 100 }));
        await api(`/admin/crash-courses/${sessionId}/materials`, {
          method: "POST",
          body: JSON.stringify({ kind, title: title.trim(), r2_key: pre.r2_key, file_size: up.size }),
        });
      } else {
        await api(`/admin/crash-courses/${sessionId}/materials`, {
          method: "POST",
          body: JSON.stringify({ kind, title: title.trim(), url: url.trim() }),
        });
      }
      toast.success("Material added");
      reset();
      setOpen(false);
      onAdded();
    } catch (err) {
      const msg = errMsg(err);
      setError(msg.startsWith("422") ? "Enter a full link starting with https://" : msg);
      setProgress(null);
    }
  }

  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)} className="mt-3 h-10 px-2 text-link hover:text-heading">
        <Plus /> Add material
      </Button>
    );
  }

  const busy = progress !== null;
  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-3 rounded-xl border border-dashed border-input bg-muted p-4">
      <ToggleGroup
        type="single"
        value={kind}
        onValueChange={(v) => v && setKind(v as MaterialKind)}
        aria-label="Material type"
        className="flex h-11 gap-1 rounded-xl border border-input bg-background p-1"
        disabled={busy}
      >
        <ToggleGroupItem value="pdf" className={segItem}>
          <FileText /> PDF
        </ToggleGroupItem>
        <ToggleGroupItem value="recording" className={segItem}>
          <PlayCircle /> Recording
        </ToggleGroupItem>
        <ToggleGroupItem value="link" className={segItem}>
          <Link2 /> Link
        </ToggleGroupItem>
      </ToggleGroup>
      <div className="space-y-1.5">
        <Label htmlFor={ids.title} className="text-sm font-bold text-heading">
          Title
        </Label>
        <Input
          id={ids.title}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={255}
          placeholder={kind === "pdf" ? "e.g. Slides" : kind === "recording" ? "e.g. Session recording" : "e.g. Practice worksheet"}
          className="h-11 bg-background"
          disabled={busy}
        />
      </div>
      {kind === "pdf" ? (
        <div className="space-y-1.5">
          <Label htmlFor={ids.file} className="text-sm font-bold text-heading">
            PDF file
          </Label>
          <Input
            key="file"
            id={ids.file}
            type="file"
            accept="application/pdf,.pdf"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setError(null);
              if (f && f.size > RAW_MAX_BYTES) {
                setError(`File is too large (${formatSize(f.size)}). Maximum is 20 MB.`);
                setFile(null);
                return;
              }
              setFile(f);
              if (f && !title.trim()) setTitle(f.name.replace(/\.pdf$/i, ""));
            }}
            className="h-11 bg-background pt-2.5"
          />
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor={ids.url} className="text-sm font-bold text-heading">
            Link
          </Label>
          <Input
            key="url"
            id={ids.url}
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={kind === "recording" ? "https://youtube.com/…" : "https://…"}
            className="h-11 bg-background"
            disabled={busy}
          />
        </div>
      )}
      {progress && (
        <div aria-live="polite">
          <p className="text-sm font-semibold text-heading">{progress.label}</p>
          <Progress value={progress.pct} aria-label="Upload progress" className="mt-1.5 h-2 bg-secondary [&>div]:bg-brand" />
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2.5">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          disabled={busy}
          className="h-10 bg-background"
        >
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className="h-10">
          {busy ? "Adding…" : "Add"}
        </Button>
      </div>
    </form>
  );
}
