"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Bell, ChevronDown, DollarSign, FileText, LayoutDashboard, Loader2, LogOut, Menu, Moon, Package, Scissors,
  Search, Settings, ShieldAlert, ShoppingCart, Sun, TrendingUp, Users, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { CommandPalette } from "@/components/command-palette";
import { isManagement, useAuthStore } from "@/lib/auth-store";
import { useDashboardStats } from "@/lib/hooks";
import { useThemeStore } from "@/lib/theme-store";

const NAV_ITEMS = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/dashboard/production", icon: Scissors, label: "Production" },
  { href: "/dashboard/inventory", icon: Package, label: "Inventory" },
  { href: "/dashboard/sales", icon: ShoppingCart, label: "Sales" },
  { href: "/dashboard/finance", icon: DollarSign, label: "Finance" },
  { href: "/dashboard/records", icon: Users, label: "Directory" },
  { href: "/dashboard/reports", icon: FileText, label: "Reports" },
  { href: "/dashboard/predictions", icon: TrendingUp, label: "Predictions" },
];

const isActive = (pathname: string, href: string) =>
  pathname === href || (href !== "/dashboard" && pathname.startsWith(href));

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, close]);
  return ref;
}

/** Live alerts computed by the API (low stock, overdue invoices, shipments at sea). */
function AlertsBell() {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const { data } = useDashboardStats();
  const alerts = data ? [
    data.inventory.low_stock_count > 0 && {
      tone: "#F43F5E", title: `${data.inventory.low_stock_count} product(s) low on stock`,
      detail: data.inventory.low_stock_items.map((i) => i.name).slice(0, 3).join(", "), href: "/dashboard/inventory",
    },
    data.sales.overdue_invoices > 0 && {
      tone: "#F59E0B", title: `${data.sales.overdue_invoices} overdue invoice(s)`,
      detail: "Buyers past their due date", href: "/dashboard/sales",
    },
    data.inventory.shipments_in_transit > 0 && {
      tone: "#3B82F6", title: `${data.inventory.shipments_in_transit} shipment(s) in transit`,
      detail: "Mark them received when they land in KSA", href: "/dashboard/inventory",
    },
    !data.profit_last_30_days.rate_configured && {
      tone: "#8B5CF6", title: "Exchange rate not set", detail: "Set SAR → PKR in Settings for profit figures",
      href: "/dashboard/settings",
    },
  ].filter(Boolean) as { tone: string; title: string; detail: string; href: string }[] : [];

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} className="top-navbar-action-btn relative" aria-label="Alerts">
        <Bell size={18} />
        {alerts.length > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
            style={{ background: "#3B82F6" }}>{alerts.length}</span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="profile-dropdown" style={{ width: 340 }}>
            <div className="px-5 py-3 text-sm font-semibold" style={{ borderBottom: "1px solid var(--border-subtle)", color: "var(--text-primary)" }}>
              Alerts
            </div>
            {alerts.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm" style={{ color: "var(--text-tertiary)" }}>Nothing needs your attention.</p>
            ) : alerts.map((a) => (
              <Link key={a.title} href={a.href} onClick={() => setOpen(false)}
                className="flex gap-3 px-5 py-3 hover:bg-[var(--bg-hover)]" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                <span className="mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: a.tone }} />
                <span>
                  <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{a.title}</span>
                  <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>{a.detail}</span>
                </span>
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const router = useRouter();
  const { user, logout } = useAuthStore();
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-lg px-1 py-1" aria-label="Account menu">
        <span className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white"
          style={{ background: "linear-gradient(135deg,#3B82F6,#8B5CF6)" }}>{user?.first_name?.[0]?.toUpperCase() ?? "?"}</span>
        <ChevronDown size={12} style={{ color: "var(--text-tertiary)" }} />
      </button>
      {open && (
        <div className="profile-dropdown">
          <div className="px-5 py-3" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
            <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{user?.full_name}</p>
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{user?.email} · {user?.role_display}</p>
          </div>
          <div className="py-1">
            <button className="profile-dropdown-item" onClick={() => { setOpen(false); router.push("/dashboard/settings"); }}>
              <Settings size={16} /> Settings & profile
            </button>
          </div>
          <div className="profile-dropdown-divider" />
          <div className="py-1">
            <button className="profile-dropdown-item" style={{ color: "#F43F5E" }}
              onClick={async () => { await logout(); router.replace("/"); }}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function NoAccess() {
  const { user, logout } = useAuthStore();
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center p-6" style={{ background: "var(--bg-primary)" }}>
      <div className="card max-w-md text-center">
        <ShieldAlert size={36} className="mx-auto" style={{ color: "var(--accent-amber)" }} />
        <h1 className="mt-3 text-lg font-bold" style={{ color: "var(--text-primary)" }}>No access to the ERP dashboard</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--text-tertiary)" }}>
          {user?.full_name}, your account role is {user?.role_display}. Only the business owner or an administrator can use the dashboard.
        </p>
        <button className="btn btn-ghost mt-5" onClick={async () => { await logout(); router.replace("/"); }}>Sign out</button>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, status, loadUser } = useAuthStore();
  const { theme, toggle, setTheme } = useThemeStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (status === "idle") void loadUser();
  }, [status, loadUser]);

  useEffect(() => {
    const saved = window.localStorage.getItem("erp-theme");
    setTheme(saved === "light" ? "light" : "dark");
  }, [setTheme]);

  useEffect(() => {
    if (status === "anonymous") router.replace("/");
  }, [status, router]);


  if (status !== "authenticated" || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: "var(--bg-primary)" }}>
        <Loader2 className="animate-spin" style={{ color: "var(--text-tertiary)" }} />
      </div>
    );
  }
  if (!isManagement(user)) return <NoAccess />;

  const openPalette = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-primary)" }}>
      <header className="top-navbar hidden lg:flex">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/dashboard" className="flex-shrink-0 text-[15px] font-bold" style={{ color: "var(--text-primary)" }}>Footwear ERP</Link>
          <div className="h-6 w-px flex-shrink-0" style={{ background: "var(--border-default)" }} />
          <nav className="top-navbar-nav">
            {NAV_ITEMS.map((item) => (
              <Link key={item.href} href={item.href} className={`top-navbar-link ${isActive(pathname, item.href) ? "active" : ""}`}>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="top-navbar-actions">
          <button className="btn btn-ghost btn-sm hidden xl:inline-flex" onClick={openPalette}>
            <Search size={14} /> Search <kbd className="text-[10px] opacity-70">Ctrl K</kbd>
          </button>
          <button onClick={toggle} className="top-navbar-action-btn" aria-label="Toggle theme">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <AlertsBell />
          <div className="h-6 w-px" style={{ background: "var(--border-default)" }} />
          <ProfileMenu />
        </div>
      </header>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between px-4 lg:hidden"
        style={{ background: "var(--bg-secondary)", borderBottom: "1px solid var(--border-default)" }}>
        <button onClick={() => setMobileOpen(true)} className="top-navbar-action-btn" aria-label="Open menu"><Menu size={20} /></button>
        <span className="font-bold" style={{ color: "var(--text-primary)" }}>Footwear ERP</span>
        <div className="flex items-center gap-1">
          <button onClick={toggle} className="top-navbar-action-btn" aria-label="Toggle theme">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <AlertsBell />
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div className="fixed inset-0 z-40 lg:hidden" style={{ background: "rgba(0,0,0,0.5)" }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside className="fixed left-0 top-0 z-50 flex h-screen w-[280px] flex-col lg:hidden"
              style={{ background: "var(--bg-secondary)", borderRight: "1px solid var(--border-default)" }}
              initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
              <div className="flex h-14 items-center justify-between px-4" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                <span className="font-bold" style={{ color: "var(--text-primary)" }}>Footwear ERP</span>
                <button onClick={() => setMobileOpen(false)} className="top-navbar-action-btn" aria-label="Close menu"><X size={18} /></button>
              </div>
              <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
                {NAV_ITEMS.map((item) => (
                  <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                    className={`top-navbar-link w-full justify-start ${isActive(pathname, item.href) ? "active" : ""}`}
                    style={{ padding: "0.625rem 0.75rem" }}>
                    <item.icon size={18} /> {item.label}
                  </Link>
                ))}
                <Link href="/dashboard/settings" onClick={() => setMobileOpen(false)} className="top-navbar-link w-full justify-start" style={{ padding: "0.625rem 0.75rem" }}>
                  <Settings size={18} /> Settings
                </Link>
              </nav>
              <div className="px-3 py-3" style={{ borderTop: "1px solid var(--border-subtle)" }}>
                <p className="px-3 pb-2 text-xs" style={{ color: "var(--text-tertiary)" }}>{user.email}</p>
                <button className="top-navbar-link w-full justify-start" style={{ padding: "0.625rem 0.75rem", color: "#F43F5E" }}
                  onClick={async () => { await useAuthStore.getState().logout(); router.replace("/"); }}>
                  <LogOut size={18} /> Sign out
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="page-container">{children}</main>
      <CommandPalette />
    </div>
  );
}
