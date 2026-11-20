"use client";

import { motion } from "framer-motion";
import { ArrowRight, BarChart3, Eye, EyeOff, Loader2, Package, Shield, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { useAuthStore } from "@/lib/auth-store";

const FEATURES = [
  { icon: Package, title: "Production & stock", text: "Piece-rate logs, upper pool and three-location stock in one place." },
  { icon: Truck, title: "Shipments & Smart Skip", text: "Pakistan → transit → KSA, with automatic fulfilment from the next location." },
  { icon: BarChart3, title: "Ledgers & profit", text: "Buyer, worker, supplier and salesman balances with real profit & loss." },
  { icon: Shield, title: "Secure by design", text: "Role-based access, audited changes and signed sessions." },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, loadUser, status, error, clearError } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => { void loadUser(); }, [loadUser]);
  useEffect(() => { if (status === "authenticated") router.replace("/dashboard"); }, [status, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await login(email, password)) router.replace("/dashboard");
  };

  return (
    <main className="min-h-screen grid lg:grid-cols-2" style={{ background: "var(--bg-primary)" }}>
      <section className="hidden lg:flex flex-col justify-between p-12 gradient-mesh" style={{ borderRight: "1px solid var(--border-subtle)" }}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: "linear-gradient(135deg,#3B82F6,#1D4ED8)" }}>
            <Package size={20} color="white" />
          </div>
          <span className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>Footwear ERP</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold leading-tight" style={{ color: "var(--text-primary)" }}>
            Factory floor to Saudi wholesale,<br />in one accurate system.
          </h1>
          <div className="mt-10 grid grid-cols-2 gap-5">
            {FEATURES.map((f, i) => (
              <motion.div key={f.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * i }}
                className="glass rounded-xl p-4">
                <f.icon size={18} style={{ color: "var(--accent-blue-light)" }} />
                <p className="mt-2 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{f.title}</p>
                <p className="mt-1 text-xs" style={{ color: "var(--text-tertiary)" }}>{f.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Custom Footwear ERP · Final Year Project, Air University Islamabad</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <motion.form onSubmit={submit} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="card w-full max-w-sm" noValidate>
          <h2 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>Sign in</h2>
          <p className="mb-6 mt-1 text-sm" style={{ color: "var(--text-tertiary)" }}>Use the account created by your administrator.</p>

          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" className="input-field mb-4" value={email} required
            onChange={(e) => { setEmail(e.target.value); if (error) clearError(); }} />

          <label className="field-label" htmlFor="password">Password</label>
          <div className="relative mb-2">
            <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
              className="input-field pr-11" value={password} required
              onChange={(e) => { setPassword(e.target.value); if (error) clearError(); }} />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-tertiary)" }}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error && <p className="field-error mb-2" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary mt-4 w-full" disabled={status === "loading" || !email || !password}>
            {status === "loading" ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />} Sign in
          </button>
        </motion.form>
      </section>
    </main>
  );
}
