"use client";

import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { errorMessage } from "@/lib/api";
import { exportTable } from "@/lib/export-utils";

import { useToast } from "./toast";

type Kind = Parameters<typeof exportTable>[0];

/** Dropdown that downloads a table from the API as CSV or Excel. */
export function ExportButton({ kind, params, label = "Export" }: { kind: Kind; params?: Record<string, string>; label?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"csv" | "xlsx" | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const run = async (format: "csv" | "xlsx") => {
    setBusy(format);
    try {
      await exportTable(kind, format, params);
      setOpen(false);
    } catch (e) {
      toast.error("Export failed", errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen((v) => !v)} aria-haspopup="menu">
        <Download size={14} /> {label}
      </button>
      {open && (
        <div className="profile-dropdown" style={{ minWidth: 200 }} role="menu">
          <div className="py-1">
            <button className="profile-dropdown-item" onClick={() => run("xlsx")} disabled={!!busy}>
              {busy === "xlsx" ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />} Excel (.xlsx)
            </button>
            <button className="profile-dropdown-item" onClick={() => run("csv")} disabled={!!busy}>
              {busy === "csv" ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />} CSV
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
