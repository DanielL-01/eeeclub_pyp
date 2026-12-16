"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminPaper } from "@/lib/types";

function fmtSize(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

export default function AdminPapersPage() {
  const [papers, setPapers] = useState<AdminPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPapers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<AdminPaper[]>("/admin/papers");
      setPapers(data ?? []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPapers();
  }, [loadPapers]);

  async function deletePaper(id: string, label: string) {
    if (!confirm(`Delete "${label}"? This also removes the file from R2.`)) return;
    setDeletingId(id);
    try {
      await api(`/admin/papers/${id}`, { method: "DELETE" });
      loadPapers();
    } catch (err) {
      alert("Delete failed: " + String(err));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">All papers</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {!loading && papers.length > 0
            ? `${papers.length} paper${papers.length === 1 ? "" : "s"} in the library.`
            : "Manage the paper library."}
        </p>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : papers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No papers yet.</p>
      ) : (
        <div className="rounded-lg border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course</TableHead>
                <TableHead>Year</TableHead>
                <TableHead>Sem</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Tags</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {papers.map((p) => {
                const label = `${p.course_code} ${p.academic_year} ${p.semester} ${p.exam_type}`;
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      {p.course_code}
                    </TableCell>
                    <TableCell>{p.academic_year}</TableCell>
                    <TableCell>{p.semester}</TableCell>
                    <TableCell>{p.exam_type}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.title ?? "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {p.tags.length ? (
                          p.tags.map((t) => (
                            <Badge
                              key={t.id}
                              variant="secondary"
                              className="text-xs"
                            >
                              {t.name}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground whitespace-nowrap">
                      {fmtSize(p.file_size)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={deletingId === p.id}
                        onClick={() => deletePaper(p.id, label)}
                      >
                        {deletingId === p.id ? "Deleting…" : "Delete"}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
