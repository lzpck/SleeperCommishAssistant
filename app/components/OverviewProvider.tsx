"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Overview } from "@/lib/types";

type Value = {
  overview: Overview | null;
  error: string | null;
  syncing: boolean;
  /** Re-reads counts; call after anything that changes leagues, reviews or sync state. */
  reload: () => Promise<void>;
  sync: () => Promise<void>;
};

const Ctx = createContext<Value | null>(null);

export function useOverview(): Value {
  const value = useContext(Ctx);
  if (!value) throw new Error("useOverview fora do OverviewProvider");
  return value;
}

export default function OverviewProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/overview");
      if (!res.ok) throw new Error();
      setOverview((await res.json()) as Overview);
      setError(null);
    } catch {
      setError("Não foi possível carregar os dados.");
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    fetch("/api/overview")
      .then((res) => (res.ok ? (res.json() as Promise<Overview>) : Promise.reject()))
      .then((data) => {
        if (!ignore) setOverview(data);
      })
      .catch(() => {
        if (!ignore) setError("Não foi possível carregar os dados.");
      });
    return () => {
      ignore = true;
    };
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Falha ao atualizar.");
        return;
      }
      await reload();
      router.refresh();
    } catch {
      setError("Falha ao conectar com a API do Sleeper.");
    } finally {
      setSyncing(false);
    }
  }, [reload, router]);

  return <Ctx.Provider value={{ overview, error, syncing, reload, sync }}>{children}</Ctx.Provider>;
}
