"use client";

/**
 * Small, dependency-free UI kit built on the SLATE design tokens in globals.css.
 */
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Inbox, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { errorMessage } from "@/lib/api";

/* ── Layout ───────────────────────────────────────────── */
export function PageHeader({ title, subtitle, actions, back }: {
  title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string };
}) {
  return (
    <div className="page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && <Link href={back.href} className="link text-xs">← {back.label}</Link>}
        <h1 className="truncate">{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, padded = true }: {
  title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; padded?: boolean;
}) {
  return (
    <section className={cn("card", className)} style={padded ? undefined : { padding: 0 }}>
      {(title || actions) && (
        <div className={cn("mb-4 flex items-center justify-between gap-3", !padded && "px-5 pt-5")}>
          {title && <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{title}</h2>}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const TONES = {
  blue: "var(--accent-blue)",
  emerald: "var(--accent-emerald)",
  amber: "var(--accent-amber)",
  rose: "var(--accent-rose)",
  violet: "var(--accent-violet)",
} as const;
export type Tone = keyof typeof TONES;

export function StatCard({ label, value, hint, icon, tone = "blue", href }: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: Tone; href?: string;
}) {
  const body = (
    <div className="stat-card h-full" style={{ cursor: href ? "pointer" : undefined }}>
      {icon && (
        <div className="stat-icon" style={{ background: `color-mix(in srgb, ${TONES[tone]} 15%, transparent)`, color: TONES[tone] }}>
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>{label}</p>
        <p className="font-mono text-xl font-bold truncate" style={{ color: "var(--text-primary)" }}>{value}</p>
        {hint && <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>{hint}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/* ── Feedback ─────────────────────────────────────────── */
export function Badge({ tone = "gray", children }: { tone?: Tone | "gray"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm" style={{ color: "var(--text-tertiary)" }} role="status">
      <Loader2 size={18} className="animate-spin" /> {label}
    </div>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <Inbox size={32} style={{ color: "var(--text-muted)" }} />
      <p className="font-semibold" style={{ color: "var(--text-secondary)" }}>{title}</p>
      {message && <p className="max-w-md text-sm" style={{ color: "var(--text-tertiary)" }}>{message}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = errorMessage(error, "The data could not be loaded.");
  return (
    <div className="callout callout-warning flex items-center justify-between gap-3">
      <span className="flex items-center gap-2"><AlertTriangle size={16} /> {message}</span>
      {onRetry && <button className="btn btn-ghost btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

/* ── Forms ────────────────────────────────────────────── */
export function Field({ label, hint, error, children, className }: {
  label: string; hint?: ReactNode; error?: string | null; children: (id: string) => ReactNode; className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">{label}</label>
      {children(id)}
      {hint && !error && <p className="field-hint">{hint}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

export function TextInput({ label, hint, value, onChange, type = "text", required, placeholder, min, max, step, className, autoFocus, disabled }: {
  label: string; hint?: ReactNode; value: string | number; onChange: (v: string) => void; type?: string; required?: boolean;
  placeholder?: string; min?: number | string; max?: number | string; step?: number | string; className?: string;
  autoFocus?: boolean; disabled?: boolean;
}) {
  return (
    <Field label={label + (required ? " *" : "")} hint={hint} className={className}>
      {(id) => (
        <input id={id} className="input-field input-sm" type={type} value={value} required={required}
          placeholder={placeholder} min={min} max={max} step={step} autoFocus={autoFocus} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

export function SelectInput({ label, value, onChange, options, required, placeholder, hint, className, disabled }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
  required?: boolean; placeholder?: string; hint?: ReactNode; className?: string; disabled?: boolean;
}) {
  return (
    <Field label={label + (required ? " *" : "")} hint={hint} className={className}>
      {(id) => (
        <select id={id} className="input-field input-sm" value={value} required={required} disabled={disabled}
          onChange={(e) => onChange(e.target.value)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

export function TextArea({ label, value, onChange, rows = 3, placeholder, required }: {
  label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; required?: boolean;
}) {
  return (
    <Field label={label + (required ? " *" : "")}>
      {(id) => (
        <textarea id={id} className="input-field input-sm" rows={rows} value={value} placeholder={placeholder}
          required={required} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

export function Checkbox({ label, checked, onChange, hint }: {
  label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string;
}) {
  return (
    <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: "var(--text-secondary)" }}>
      <input type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>{hint}</span>}</span>
    </label>
  );
}

/* ── Overlays ─────────────────────────────────────────── */
export function Modal({ open, onClose, title, children, footer, size = "md" }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const width = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size];
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <motion.div className="absolute inset-0" style={{ background: "rgba(2,6,23,0.65)", backdropFilter: "blur(4px)" }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div className={cn("relative w-full card flex flex-col max-h-[90vh]", width)} style={{ padding: 0 }}
            initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.15 }}>
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
              <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>{title}</h3>
              <button className="top-navbar-action-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
            {footer && (
              <div className="flex justify-end gap-2 px-5 py-3" style={{ borderTop: "1px solid var(--border-subtle)" }}>{footer}</div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Ask for a reason, then run the action (used for voiding records). */
interface ReasonDialogProps {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string;
  onCancel: () => void; onConfirm: (reason: string) => Promise<void> | void;
}

export function ReasonDialog(props: ReasonDialogProps) {
  return props.open ? <ReasonDialogBody {...props} /> : null;
}

function ReasonDialogBody({ open, title, message, confirmLabel = "Confirm", onCancel, onConfirm }: ReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      <button className="btn btn-danger btn-sm" disabled={!reason.trim() || busy}
        onClick={async () => { setBusy(true); try { await onConfirm(reason.trim()); } finally { setBusy(false); } }}>
        {busy && <Loader2 size={14} className="animate-spin" />} {confirmLabel}
      </button>
    </>}>
      <p className="mb-3 text-sm" style={{ color: "var(--text-secondary)" }}>{message}</p>
      <TextArea label="Reason" value={reason} onChange={setReason} rows={2} required />
    </Modal>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", tone = "danger", onCancel, onConfirm }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; tone?: "danger" | "primary";
  onCancel: () => void; onConfirm: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      <button className={`btn btn-sm ${tone === "danger" ? "btn-danger" : "btn-primary"}`} disabled={busy}
        onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
        {busy && <Loader2 size={14} className="animate-spin" />} {confirmLabel}
      </button>
    </>}>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{message}</p>
    </Modal>
  );
}

/* ── Navigation helpers ───────────────────────────────── */
export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value}
          className={cn("tab", value === t.value && "active")} onClick={() => onChange(t.value)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={value === o.value ? "active" : ""} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Pager({ page, count, pageSize, onPage }: { page: number; count: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 px-1 pt-3 text-xs" style={{ color: "var(--text-tertiary)" }}>
      <span>{count} records · page {page} of {pages}</span>
      <div className="flex gap-2">
        <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}

/** Coloured amount: positive green, negative red (or inverted). */
export function Signed({ value, children, invert }: { value: number; children: ReactNode; invert?: boolean }) {
  const positive = invert ? value < 0 : value > 0;
  const negative = invert ? value > 0 : value < 0;
  return <span className={cn("font-mono", positive && "text-pos", negative && "text-neg")}>{children}</span>;
}
