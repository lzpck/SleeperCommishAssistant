"use client";

import { useSyncExternalStore } from "react";
import Icon from "./Icon";

const subscribe = (cb: () => void) => {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
};

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme ?? "dark",
    () => "dark",
  );
  const next = theme === "dark" ? "light" : "dark";

  function toggle() {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // private mode: the choice just doesn't persist
    }
  }

  return (
    <button
      onClick={toggle}
      aria-label={`Mudar para tema ${next === "dark" ? "escuro" : "claro"}`}
      className={`inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-muted transition-colors hover:text-foreground ${className}`}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
      {theme === "dark" ? "Tema claro" : "Tema escuro"}
    </button>
  );
}
