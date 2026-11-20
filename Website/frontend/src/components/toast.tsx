"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, AlertTriangle, XCircle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "warning" | "info";

interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextValue {
  toast: (type: ToastType, title: string, message?: string) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be inside ToastProvider");
  return ctx;
}

const ICONS = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const COLORS = {
  success: { bg: "rgba(16,185,129,0.12)", border: "rgba(16,185,129,0.2)", text: "#10B981" },
  error: { bg: "rgba(244,63,94,0.12)", border: "rgba(244,63,94,0.2)", text: "#F43F5E" },
  warning: { bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.2)", text: "#F59E0B" },
  info: { bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.2)", text: "#3B82F6" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((type: ToastType, title: string, message?: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  const remove = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const value = useMemo<ToastContextValue>(() => ({
    toast: addToast,
    success: (t, m) => addToast("success", t, m),
    error: (t, m) => addToast("error", t, m),
  }), [addToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Toast container — fixed top-right */}
      <div className="fixed top-4 right-4 z-[200] flex flex-col gap-2 w-80">
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon = ICONS[t.type];
            const colors = COLORS[t.type];
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, x: 80, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 80, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className="flex items-start gap-3 p-3.5 rounded-xl"
                style={{
                  background: "#1E293B",
                  border: `1px solid ${colors.border}`,
                  backdropFilter: "blur(20px)",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
                }}
              >
                <Icon size={18} style={{ color: colors.text, marginTop: "1px", flexShrink: 0 }} />
                <div className="flex-1 min-w-0">
                  <p style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#F1F5F9" }}>{t.title}</p>
                  {t.message && (
                    <p style={{ fontSize: "0.75rem", color: "#94A3B8", marginTop: "2px" }}>{t.message}</p>
                  )}
                </div>
                <button onClick={() => remove(t.id)}
                  style={{ color: "#475569", background: "none", border: "none", cursor: "pointer", flexShrink: 0 }}>
                  <X size={14} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
