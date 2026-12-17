"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AdminStats } from "@/lib/types";

type Ctx = {
  /** Optional count chip next to the H1 rendered by the admin layout. */
  count?: number;
  setCount: (n: number | undefined) => void;
  /** Open corrections, shown as a badge on the Corrections tab. */
  openCorrections?: number;
  /** Contributions waiting for review, shown as a badge on the Contributions tab. */
  pendingContributions?: number;
  /** Re-fetch both tab badges (call after changing a correction or contribution). */
  refreshOpenCorrections: () => void;
};

const AdminCtx = createContext<Ctx>({ setCount: () => {}, refreshOpenCorrections: () => {} });

export function AdminHeaderProvider({ children }: { children: React.ReactNode }) {
  const [count, setCount] = useState<number | undefined>(undefined);
  const [openCorrections, setOpenCorrections] = useState<number | undefined>(undefined);
  const [pendingContributions, setPendingContributions] = useState<number | undefined>(undefined);

  const refreshOpenCorrections = useCallback(() => {
    api<AdminStats>("/admin/stats")
      .then((s) => {
        if (!s) return;
        setOpenCorrections(s.open_corrections);
        setPendingContributions(s.pending_contributions);
      })
      .catch(() => {});
  }, []);

  useEffect(() => refreshOpenCorrections(), [refreshOpenCorrections]);

  return (
    <AdminCtx.Provider value={{ count, setCount, openCorrections, pendingContributions, refreshOpenCorrections }}>
      {children}
    </AdminCtx.Provider>
  );
}

export function useAdminHeader() {
  return useContext(AdminCtx);
}

export function useAdminHeaderCount() {
  return useContext(AdminCtx).count;
}

/** Call from a page to show `n` in the header chip (cleared on unmount). */
export function useSetAdminCount(n: number | undefined) {
  const { setCount } = useContext(AdminCtx);
  useEffect(() => {
    setCount(n);
    return () => setCount(undefined);
  }, [n, setCount]);
}
