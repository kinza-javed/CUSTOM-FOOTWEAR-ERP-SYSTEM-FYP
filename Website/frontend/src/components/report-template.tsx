"use client";

import { FileDown, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { errorMessage } from "@/lib/api";

import { useToast } from "./toast";

/** A downloadable report tile used on the Reports page. */
export function ReportTile({ icon, title, description, actions }: {
  icon: ReactNode; title: string; description: string; actions: { label: string; run: () => Promise<void> }[];
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="stat-icon" style={{ background: "var(--accent-blue-glow)", color: "var(--accent-blue)" }}>{icon}</div>
        <div>
          <p className="font-semibold" style={{ color: "var(--text-primary)" }}>{title}</p>
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{description}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        {actions.map((a) => (
          <button key={a.label} className="btn btn-ghost btn-sm" disabled={!!busy}
            onClick={async () => {
              setBusy(a.label);
              try { await a.run(); } catch (e) { toast.error("Download failed", errorMessage(e)); } finally { setBusy(null); }
            }}>
            {busy === a.label ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
