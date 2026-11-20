"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useToast } from "@/components/toast";
import { Badge, Card, ConfirmDialog, ErrorState, Modal, PageHeader, SelectInput, Spinner, Tabs, TextInput } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { Company, Role, User } from "@/lib/api-contracts";
import { useAuthStore } from "@/lib/auth-store";
import { CoreAPI } from "@/lib/core-api";
import { formatDateTime } from "@/lib/currency";
import { useAuditLogs, useCompany, useUsers } from "@/lib/hooks";
import { refreshKeys } from "@/components/forms";

type Tab = "company" | "profile" | "users" | "audit";

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>("company");
  return (
    <>
      <PageHeader title="Settings" subtitle="Company profile, business rules, your account and user access." />
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "company", label: "Company & business rules" }, { value: "profile", label: "My account" },
        { value: "users", label: "Users" }, { value: "audit", label: "Audit log" },
      ]} />
      {tab === "company" && <CompanyTab />}
      {tab === "profile" && <ProfileTab />}
      {tab === "users" && <UsersTab />}
      {tab === "audit" && <AuditTab />}
    </>
  );
}

function CompanyTab() {
  const { data, error, isLoading, mutate } = useCompany();
  if (error) return <ErrorState error={error} onRetry={() => mutate()} />;
  if (isLoading || !data) return <Spinner />;
  return <CompanyForm key={data.updated_at} company={data} onSaved={() => mutate()} />;
}

function CompanyForm({ company, onSaved }: { company: Company; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<Partial<Company>>(company);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Company>(k: K) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setBusy(true);
    try {
      const { logo: _logo, id: _id, updated_at: _u, currency_primary: _c1, currency_secondary: _c2, ...rest } = form;
      void _logo; void _id; void _u; void _c1; void _c2;
      const payload = { ...rest, sar_to_pkr_rate: rest.sar_to_pkr_rate === null || (rest.sar_to_pkr_rate as unknown) === "" ? null : Number(rest.sar_to_pkr_rate),
        default_shipment_cost_per_dozen_sar: Number(rest.default_shipment_cost_per_dozen_sar ?? 0), default_credit_days: Number(rest.default_credit_days ?? 30) };
      await CoreAPI.updateCompany(payload);
      toast.success("Settings saved");
      onSaved();
      void refreshKeys("/finance/", "/reports/", "/core/", "/inventory/");
    } catch (e) { toast.error("Could not save settings", errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card title="Business rules">
        <div className="space-y-4">
          <TextInput label="Exchange rate: PKR for 1 SAR" type="number" min={0.0001} step="0.0001" value={form.sar_to_pkr_rate ?? ""}
            onChange={set("sar_to_pkr_rate")} hint="Entered by you; there is no live rate. Used to combine SAR sales with PKR costs in profit reports." />
          <TextInput label="Default transport cost (SAR per dozen)" type="number" min={0} step="0.01" value={form.default_shipment_cost_per_dozen_sar ?? 0}
            onChange={set("default_shipment_cost_per_dozen_sar")} hint="Suggested for new shipments; each shipment locks its own rate." />
          <TextInput label="Buyer credit period (days)" type="number" min={0} max={365} value={form.default_credit_days ?? 30}
            onChange={set("default_credit_days")} hint="Invoices are due this many days after the invoice date unless set otherwise." />
        </div>
      </Card>
      <Card title="Company profile" actions={<button className="btn btn-primary btn-sm" disabled={busy || !form.name} onClick={save}>Save all</button>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput label="Company name" value={form.name ?? ""} onChange={set("name")} required />
          <TextInput label="Owner name" value={form.owner_name ?? ""} onChange={set("owner_name")} />
          <TextInput label="Tagline" value={form.tagline ?? ""} onChange={set("tagline")} className="sm:col-span-2" />
          <TextInput label="Email" type="email" value={form.email ?? ""} onChange={set("email")} />
          <TextInput label="Phone" value={form.phone ?? ""} onChange={set("phone")} />
          <TextInput label="Pakistan address" value={form.address_pakistan ?? ""} onChange={set("address_pakistan")} className="sm:col-span-2" />
          <TextInput label="Saudi Arabia address" value={form.address_saudi ?? ""} onChange={set("address_saudi")} className="sm:col-span-2" />
          <TextInput label="Tax ID" value={form.tax_id ?? ""} onChange={set("tax_id")} />
        </div>
        <p className="mt-3 text-xs text-muted">The company name, tagline and contact details appear on PDF invoices and reports.</p>
      </Card>
    </div>
  );
}

function ProfileTab() {
  const toast = useToast();
  const { user, setUser, logout } = useAuthStore();
  const router = useRouter();
  const [profile, setProfile] = useState({ first_name: user?.first_name ?? "", last_name: user?.last_name ?? "", phone: user?.phone ?? "" });
  const [pw, setPw] = useState({ old: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card title="Profile" actions={<button className="btn btn-primary btn-sm" disabled={busy || !profile.first_name} onClick={async () => {
        setBusy(true);
        try { const u = await CoreAPI.updateProfile(profile); setUser(u); toast.success("Profile updated"); }
        catch (e) { toast.error("Could not update profile", errorMessage(e)); } finally { setBusy(false); }
      }}>Save</button>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput label="First name" value={profile.first_name} onChange={(v) => setProfile({ ...profile, first_name: v })} required />
          <TextInput label="Last name" value={profile.last_name} onChange={(v) => setProfile({ ...profile, last_name: v })} />
          <TextInput label="Phone" value={profile.phone} onChange={(v) => setProfile({ ...profile, phone: v })} />
          <TextInput label="Email" value={user?.email ?? ""} onChange={() => undefined} disabled hint={`Role: ${user?.role_display}`} />
        </div>
      </Card>
      <Card title="Change password">
        <div className="space-y-4">
          <TextInput label="Current password" type="password" value={pw.old} onChange={(v) => setPw({ ...pw, old: v })} />
          <TextInput label="New password" type="password" value={pw.next} onChange={(v) => setPw({ ...pw, next: v })}
            hint="At least 10 characters; not a common or all-numeric password." />
          <TextInput label="Confirm new password" type="password" value={pw.confirm} onChange={(v) => setPw({ ...pw, confirm: v })} />
          {pw.confirm && pw.next !== pw.confirm && <p className="field-error">Passwords do not match.</p>}
          <button className="btn btn-primary btn-sm" disabled={busy || !pw.old || pw.next.length < 10 || pw.next !== pw.confirm} onClick={async () => {
            setBusy(true);
            try {
              await CoreAPI.changePassword(pw.old, pw.next);
              toast.success("Password changed", "Please sign in again.");
              await logout();
              router.replace("/");
            } catch (e) { toast.error("Could not change password", errorMessage(e)); } finally { setBusy(false); }
          }}>Change password</button>
        </div>
      </Card>
    </div>
  );
}

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: "OWNER", label: "Business Owner (full access)" }, { value: "ADMIN", label: "System Admin (full access)" },
  { value: "SALESMAN", label: "Salesman (no dashboard access yet)" }, { value: "WORKER", label: "Factory Worker (no dashboard access yet)" },
  { value: "BUYER", label: "Wholesale Buyer (no dashboard access yet)" },
];

function UsersTab() {
  const toast = useToast();
  const me = useAuthStore((s) => s.user);
  const { data, error, isLoading, mutate } = useUsers();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ email: "", first_name: "", last_name: "", role: "OWNER" as Role, password: "", confirm_password: "" });
  const [deactivating, setDeactivating] = useState<User | null>(null);
  if (error) return <ErrorState error={error} />;
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted">Only Owner and Admin accounts can use the ERP dashboard and mobile app.</p>
        <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New user</button>
      </div>
      {isLoading && !data ? <Spinner /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th /></tr></thead>
          <tbody>{data?.results.map((u) => (
            <tr key={u.id}>
              <td>{u.full_name}</td><td>{u.email}</td><td>{u.role_display}</td>
              <td>{u.is_active ? <Badge tone="emerald">Active</Badge> : <Badge tone="gray">Deactivated</Badge>}</td>
              <td>{u.last_login ? formatDateTime(u.last_login) : "Never"}</td>
              <td className="text-right">
                {u.id !== me?.id && u.is_active && <button className="btn btn-ghost btn-sm" onClick={() => setDeactivating(u)}>Deactivate</button>}
                {u.id !== me?.id && !u.is_active && <button className="btn btn-ghost btn-sm" onClick={async () => {
                  try { await CoreAPI.updateUser(u.id, { is_active: true }); toast.success("User reactivated"); void mutate(); }
                  catch (e) { toast.error("Could not reactivate", errorMessage(e)); }
                }}>Reactivate</button>}
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="New user" footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setCreating(false)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={!form.email || !form.first_name || form.password.length < 10 || form.password !== form.confirm_password}
          onClick={async () => {
            try {
              await CoreAPI.createUser(form);
              toast.success("User created", form.email);
              setCreating(false);
              setForm({ email: "", first_name: "", last_name: "", role: "OWNER", password: "", confirm_password: "" });
              void mutate();
            } catch (e) { toast.error("Could not create user", errorMessage(e)); }
          }}>Create</button>
      </>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput label="First name" value={form.first_name} onChange={(v) => setForm({ ...form, first_name: v })} required />
          <TextInput label="Last name" value={form.last_name} onChange={(v) => setForm({ ...form, last_name: v })} />
          <TextInput label="Email" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} required className="sm:col-span-2" />
          <SelectInput label="Role" value={form.role} onChange={(v) => setForm({ ...form, role: v as Role })}
            options={ROLE_OPTIONS.filter((r) => r.value !== "ADMIN" || me?.role === "ADMIN")} className="sm:col-span-2" />
          <TextInput label="Password" type="password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} hint="At least 10 characters." />
          <TextInput label="Confirm password" type="password" value={form.confirm_password} onChange={(v) => setForm({ ...form, confirm_password: v })} />
        </div>
      </Modal>
      <ConfirmDialog open={!!deactivating} title="Deactivate user" confirmLabel="Deactivate"
        message={`${deactivating?.full_name} will no longer be able to sign in. Their history is kept.`}
        onCancel={() => setDeactivating(null)}
        onConfirm={async () => {
          if (!deactivating) return;
          try { await CoreAPI.deactivateUser(deactivating.id); toast.success("User deactivated"); setDeactivating(null); void mutate(); }
          catch (e) { toast.error("Could not deactivate", errorMessage(e)); }
        }} />
    </Card>
  );
}

function AuditTab() {
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = useAuditLogs({ page, page_size: 50 });
  if (error) return <ErrorState error={error} />;
  return (
    <Card padded={false}>
      {isLoading && !data ? <Spinner /> : (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Record</th><th>IP</th></tr></thead>
          <tbody>{data?.results.map((a) => (
            <tr key={a.id}>
              <td>{formatDateTime(a.timestamp)}</td><td>{a.user_email}</td>
              <td><Badge tone={a.action === "DELETE" ? "rose" : a.action === "CREATE" ? "emerald" : a.action === "UPDATE" ? "blue" : "gray"}>{a.action.toLowerCase()}</Badge></td>
              <td>{a.model_name} <span className="font-mono text-xs text-muted">{a.object_id.slice(0, 8)}</span></td>
              <td className="font-mono text-xs">{a.ip_address ?? "—"}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      {data && data.count > 50 && (
        <div className="flex justify-end gap-2 p-4">
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
          <button className="btn btn-ghost btn-sm" disabled={!data.next} onClick={() => setPage(page + 1)}>Older</button>
        </div>
      )}
    </Card>
  );
}
