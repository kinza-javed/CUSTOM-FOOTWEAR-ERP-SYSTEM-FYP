"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, LayoutDashboard, Package, ShoppingCart, DollarSign,
  Users, FileText, TrendingUp, Settings, LogOut, ArrowRight,
  Command, Scissors,
} from "lucide-react";

import { useAuthStore } from "@/lib/auth-store";

interface CommandItem {
  id: string;
  icon: React.ElementType;
  label: string;
  description: string;
  action: () => void;
  category: string;
  keywords?: string[];
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const go = (path: string) => () => router.push(path);
  const commands: CommandItem[] = [
    { id: "nav-dashboard", icon: LayoutDashboard, label: "Dashboard", description: "Overview & KPIs", action: go("/dashboard"), category: "Navigation", keywords: ["home", "overview"] },
    { id: "nav-production", icon: Scissors, label: "Production & Payroll", description: "Worker logs, payments, upper pool", action: go("/dashboard/production"), category: "Navigation", keywords: ["worker", "piece rate", "upper"] },
    { id: "nav-inventory", icon: Package, label: "Inventory", description: "Products, stock and shipments", action: go("/dashboard/inventory"), category: "Navigation", keywords: ["products", "stock", "shipment"] },
    { id: "nav-sales", icon: ShoppingCart, label: "Sales & Invoices", description: "Invoices, buyers and payments", action: go("/dashboard/sales"), category: "Navigation", keywords: ["invoice", "order", "buyer"] },
    { id: "nav-finance", icon: DollarSign, label: "Finance", description: "Profit & loss, expenses, ledgers", action: go("/dashboard/finance"), category: "Navigation", keywords: ["money", "profit", "expense", "supplier"] },
    { id: "nav-records", icon: Users, label: "Directory", description: "Buyers, workers, salesmen, suppliers", action: go("/dashboard/records"), category: "Navigation", keywords: ["contacts", "ledger"] },
    { id: "nav-reports", icon: FileText, label: "Reports", description: "Analytics, exports and PDFs", action: go("/dashboard/reports"), category: "Navigation", keywords: ["analytics", "pdf", "excel"] },
    { id: "nav-predictions", icon: TrendingUp, label: "Predictions", description: "Statistical demand forecast & trust scores", action: go("/dashboard/predictions"), category: "Navigation", keywords: ["forecast", "trend"] },
    { id: "nav-settings", icon: Settings, label: "Settings", description: "Company, exchange rate, users", action: go("/dashboard/settings"), category: "Navigation", keywords: ["config", "profile", "rate"] },
    { id: "sys-logout", icon: LogOut, label: "Sign out", description: "End this session", action: () => { void useAuthStore.getState().logout().then(() => router.push("/")); }, category: "System", keywords: ["logout", "exit"] },
  ];


  const filtered = query
    ? commands.filter((cmd) => {
        const q = query.toLowerCase();
        return (
          cmd.label.toLowerCase().includes(q) ||
          cmd.description.toLowerCase().includes(q) ||
          cmd.keywords?.some((k) => k.includes(q))
        );
      })
    : commands;

  // Group by category
  const grouped = filtered.reduce<Record<string, CommandItem[]>>((acc, cmd) => {
    (acc[cmd.category] = acc[cmd.category] || []).push(cmd);
    return acc;
  }, {});

  const flatFiltered = Object.values(grouped).flat();

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery("");
        setSelectedIndex(0);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const handleKeyNav = (e: React.KeyboardEvent) => {
    if (!flatFiltered.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatFiltered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + flatFiltered.length) % flatFiltered.length);
    } else if (e.key === "Enter" && flatFiltered[selectedIndex]) {
      flatFiltered[selectedIndex].action();
      setOpen(false);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100]" style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
        onClick={() => setOpen(false)}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: -20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.15 }}
          className="mx-auto mt-[15vh] w-full max-w-lg rounded-2xl overflow-hidden"
          style={{ background: "#1E293B", border: "1px solid rgba(255,255,255,0.1)", boxShadow: "0 25px 50px rgba(0,0,0,0.5)" }}
          onClick={(e) => e.stopPropagation()}>

          {/* Search input */}
          <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: "1px solid rgba(148,163,184,0.1)" }}>
            <Search size={18} style={{ color: "#64748B" }} />
            <input ref={inputRef} type="text" placeholder="Type a command or search..."
              value={query} onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
              onKeyDown={handleKeyNav}
              className="flex-1 bg-transparent outline-none"
              style={{ color: "#F1F5F9", fontSize: "0.9375rem", border: "none" }} />
            <kbd className="hidden sm:flex items-center gap-1 px-2 py-0.5 rounded text-xs"
              style={{ background: "rgba(148,163,184,0.1)", color: "#64748B", fontSize: "0.6875rem" }}>
              ESC
            </kbd>
          </div>

          {/* Results */}
          <div className="max-h-[50vh] overflow-y-auto py-2">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <p className="px-4 py-1.5" style={{ fontSize: "0.6875rem", fontWeight: 600, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  {category}
                </p>
                {items.map((cmd) => {
                  const globalIndex = flatFiltered.indexOf(cmd);
                  const isSelected = globalIndex === selectedIndex;
                  return (
                    <button key={cmd.id}
                      onClick={() => { cmd.action(); setOpen(false); }}
                      onMouseEnter={() => setSelectedIndex(globalIndex)}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                      style={{
                        background: isSelected ? "rgba(59,130,246,0.1)" : "transparent",
                        border: "none", cursor: "pointer",
                      }}>
                      <cmd.icon size={16} style={{ color: isSelected ? "#60A5FA" : "#64748B" }} />
                      <div className="flex-1 min-w-0">
                        <p style={{ fontSize: "0.875rem", fontWeight: 500, color: isSelected ? "#F1F5F9" : "#CBD5E1" }}>{cmd.label}</p>
                        <p style={{ fontSize: "0.6875rem", color: "#64748B" }}>{cmd.description}</p>
                      </div>
                      {isSelected && <ArrowRight size={14} style={{ color: "#60A5FA" }} />}
                    </button>
                  );
                })}
              </div>
            ))}
            {flatFiltered.length === 0 && (
              <div className="px-4 py-8 text-center">
                <p style={{ fontSize: "0.875rem", color: "#64748B" }}>No results found for &ldquo;{query}&rdquo;</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-2"
            style={{ borderTop: "1px solid rgba(148,163,184,0.08)", background: "rgba(15,23,42,0.3)" }}>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1 text-xs" style={{ color: "#475569" }}>
                <kbd className="px-1.5 py-0.5 rounded" style={{ background: "rgba(148,163,184,0.1)", fontSize: "0.625rem" }}>↑↓</kbd> Navigate
              </span>
              <span className="flex items-center gap-1 text-xs" style={{ color: "#475569" }}>
                <kbd className="px-1.5 py-0.5 rounded" style={{ background: "rgba(148,163,184,0.1)", fontSize: "0.625rem" }}>↵</kbd> Select
              </span>
            </div>
            <span className="flex items-center gap-1 text-xs" style={{ color: "#475569" }}>
              <Command size={10} /> K to toggle
            </span>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
