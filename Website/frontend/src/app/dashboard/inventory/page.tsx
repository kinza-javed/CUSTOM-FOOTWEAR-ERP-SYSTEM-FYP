"use client";

import { Plus, Search, Ship, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { mutate } from "swr";

import { ExportButton } from "@/components/export-button";
import { VariantSelect } from "@/components/pickers";
import { useToast } from "@/components/toast";
import {
  Badge, Card, ConfirmDialog, EmptyState, ErrorState, Modal, PageHeader, Pager, SelectInput, Spinner, StatCard, Tabs,
  TextArea, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { RawMaterial, Shipment } from "@/lib/api-contracts";
import { formatDate, formatDateTime, formatDozens, formatMoney, formatNumber, todayISO } from "@/lib/currency";
import {
  useCategories, useCompany, useInventoryStats, useMaterials, useMovements, useProducts, useShipments, useVariants,
} from "@/lib/hooks";
import { InventoryAPI } from "@/lib/inventory-api";

type Tab = "products" | "shipments" | "movements" | "materials";

const refreshInventory = () =>
  mutate((key) => typeof key === "string" && (key.startsWith("/inventory/") || key.startsWith("/core/dashboard")));

export default function InventoryPage() {
  const [tab, setTab] = useState<Tab>("products");
  const { data: stats } = useInventoryStats();
  return (
    <>
      <PageHeader title="Inventory & logistics" subtitle="Stock in dozens across Pakistan Ready, In Transit and KSA Ready."
        actions={<ExportButton kind="products" />} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Pakistan ready" value={formatDozens(stats?.stock_pk)} tone="emerald" />
        <StatCard label="In transit" value={formatDozens(stats?.stock_transit)} tone="blue"
          hint={stats ? `${stats.shipments_in_transit} shipment(s)` : undefined} />
        <StatCard label="KSA ready" value={formatDozens(stats?.stock_ksa)} tone="violet" />
        <StatCard label="Low-stock products" value={formatNumber(stats?.low_stock_count)} tone={stats?.low_stock_count ? "rose" : "emerald"} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "products", label: "Products" },
        { value: "shipments", label: "Shipments" },
        { value: "movements", label: "Stock movements" },
        { value: "materials", label: "Raw materials" },
      ]} />
      {tab === "products" && <ProductsTab />}
      {tab === "shipments" && <ShipmentsTab />}
      {tab === "movements" && <MovementsTab />}
      {tab === "materials" && <MaterialsTab />}
    </>
  );
}

/* ── Products ─────────────────────────────────────────── */
function ProductsTab() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [creating, setCreating] = useState(false);
  const { data: categories } = useCategories();
  const { data, error, isLoading, mutate: reload } = useProducts({ search, category });

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-end gap-3 p-5">
        <div className="relative min-w-[220px] flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-tertiary)" }} />
          <input className="input-field input-sm pl-9" placeholder="Search name, SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input-field input-sm w-48" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={14} /> New product</button>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} onRetry={() => reload()} /></div>
        : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No products" message="Create a product with its sizes and colours." />
        : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr>
                <th>Product</th><th>Category</th><th className="text-right">PK</th><th className="text-right">Transit</th>
                <th className="text-right">KSA</th><th className="text-right">Total</th><th className="text-right">Price (SAR/dz)</th>
                <th className="text-right">Std cost (PKR/dz)</th><th className="text-right">Profit (PKR/dz)</th><th>Status</th>
              </tr></thead>
              <tbody>
                {data.results.map((p) => (
                  <tr key={p.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/inventory/product/${p.id}`)}>
                    <td><span className="font-medium">{p.name}</span><span className="block text-xs text-muted">{p.sku_prefix} · {p.variants.length} variants</span></td>
                    <td>{p.category_name}</td>
                    <td className="text-right font-mono">{p.stock_pk}</td>
                    <td className="text-right font-mono">{p.stock_transit}</td>
                    <td className="text-right font-mono">{p.stock_ksa}</td>
                    <td className="text-right font-mono font-semibold">{p.total_stock}</td>
                    <td className="text-right font-mono">{formatNumber(p.wholesale_price)}</td>
                    <td className="text-right font-mono">{formatNumber(p.total_cost)}</td>
                    <td className="text-right font-mono">
                      {p.profit_per_dozen_pkr === null ? <span className="text-muted">set rate</span>
                        : <span className={p.profit_per_dozen_pkr >= 0 ? "text-pos" : "text-neg"}>{formatNumber(p.profit_per_dozen_pkr)}</span>}
                    </td>
                    <td>{p.is_low_stock ? <Badge tone="rose">Low</Badge> : <Badge tone="emerald">OK</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <ProductCreateModal open={creating} onClose={() => setCreating(false)}
        onCreated={(id) => { setCreating(false); void refreshInventory(); router.push(`/dashboard/inventory/product/${id}`); }} />
    </Card>
  );
}

function splitList(value: string) {
  return Array.from(new Set(value.split(",").map((s) => s.trim()).filter(Boolean)));
}

function ProductCreateModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const { data: categories, mutate: reloadCategories } = useCategories();
  const [form, setForm] = useState({
    name: "", category: "", newCategory: "", wholesale_price: "", base_material_cost: "", labor_cost: "",
    shipping_cost: "", overhead_cost: "", min_stock_threshold: "10", sizes: "40, 41, 42, 43", colors: "Black, Brown", models: "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const sizes = splitList(form.sizes);
  const colors = splitList(form.colors);
  const models = splitList(form.models);
  const variantCount = sizes.length * colors.length * Math.max(1, models.length);

  const submit = async () => {
    setBusy(true);
    try {
      let categoryId = form.category;
      if (categoryId === "__new__") {
        const created = await InventoryAPI.createCategory(form.newCategory.trim());
        categoryId = created.id;
        await reloadCategories();
      }
      const variants = sizes.flatMap((size) => colors.flatMap((color) =>
        (models.length ? models : [""]).map((shoe_model) => ({ size, color, shoe_model }))));
      const num = (v: string) => (v === "" ? 0 : Number(v));
      const product = await InventoryAPI.createProduct({
        name: form.name.trim(), category: categoryId, wholesale_price: num(form.wholesale_price),
        base_material_cost: num(form.base_material_cost), labor_cost: num(form.labor_cost),
        shipping_cost: num(form.shipping_cost), overhead_cost: num(form.overhead_cost),
        min_stock_threshold: Number(form.min_stock_threshold || 0), new_variants: variants,
      });
      toast.success("Product created", `${product.name} with ${product.variants.length} variants`);
      onCreated(product.id);
    } catch (e) {
      toast.error("Could not create product", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const valid = form.name.trim() && (form.category && (form.category !== "__new__" || form.newCategory.trim())) && variantCount > 0;

  return (
    <Modal open={open} onClose={onClose} title="New product" size="lg" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={!valid || busy} onClick={submit}>Create product</button>
    </>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput label="Product name" value={form.name} onChange={set("name")} required autoFocus />
        <SelectInput label="Category" value={form.category} onChange={set("category")} required placeholder="Select…"
          options={[...(categories ?? []).map((c) => ({ value: c.id, label: c.name })), { value: "__new__", label: "+ New category…" }]} />
        {form.category === "__new__" && <TextInput label="New category name" value={form.newCategory} onChange={set("newCategory")} required />}
        <TextInput label="Wholesale price (SAR per dozen)" type="number" min={0} step="0.01" value={form.wholesale_price} onChange={set("wholesale_price")} />
        <TextInput label="Material cost (PKR per dozen)" type="number" min={0} step="0.01" value={form.base_material_cost} onChange={set("base_material_cost")} />
        <TextInput label="Labour cost (PKR per dozen)" type="number" min={0} step="0.01" value={form.labor_cost} onChange={set("labor_cost")} />
        <TextInput label="Shipping cost (PKR per dozen)" type="number" min={0} step="0.01" value={form.shipping_cost} onChange={set("shipping_cost")} />
        <TextInput label="Overhead (PKR per dozen)" type="number" min={0} step="0.01" value={form.overhead_cost} onChange={set("overhead_cost")} />
        <TextInput label="Low-stock threshold (dozens)" type="number" min={0} value={form.min_stock_threshold} onChange={set("min_stock_threshold")} />
      </div>
      <h4 className="mb-2 mt-5 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Variants</h4>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TextInput label="Sizes (comma separated)" value={form.sizes} onChange={set("sizes")} />
        <TextInput label="Colours (comma separated)" value={form.colors} onChange={set("colors")} />
        <TextInput label="Models (optional)" value={form.models} onChange={set("models")} placeholder="e.g. M-100, M-200" />
      </div>
      <p className="field-hint">{variantCount} variant(s) will be created. SKU codes are generated automatically.</p>
    </Modal>
  );
}

/* ── Shipments ────────────────────────────────────────── */
function ShipmentsTab() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [receiving, setReceiving] = useState<Shipment | null>(null);
  const [arrival, setArrival] = useState(todayISO());
  const { data, error, isLoading, mutate: reload } = useShipments({ status, page });

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <select className="input-field input-sm w-48" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
          <option value="">All shipments</option><option value="IN_TRANSIT">In transit</option><option value="ARRIVED">Arrived</option>
        </select>
        <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Ship size={14} /> Dispatch shipment</button>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} onRetry={() => reload()} /></div>
        : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No shipments" message="Dispatch Pakistan-ready stock to KSA to create a shipment." />
        : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Batch</th><th>Status</th><th>Departure</th><th>Arrival</th><th>Items</th>
                <th className="text-right">Dozens</th><th className="text-right">Sold in transit</th><th className="text-right">Cost (SAR)</th><th /></tr></thead>
              <tbody>
                {data.results.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono">{s.batch_number}</td>
                    <td>{s.status === "ARRIVED" ? <Badge tone="emerald">Arrived</Badge> : <Badge tone="blue">In transit</Badge>}</td>
                    <td>{formatDate(s.departure_date)}</td>
                    <td>{formatDate(s.arrival_date)}</td>
                    <td className="max-w-[260px] truncate" title={s.items.map((i) => `${i.sku} × ${i.quantity_dozens}`).join(", ")}>
                      {s.items.map((i) => `${i.product_name} ${i.size}/${i.color}`).join(", ")}
                    </td>
                    <td className="text-right font-mono">{s.total_dozens}</td>
                    <td className="text-right font-mono">{s.items.reduce((t, i) => t + i.quantity_sold_in_transit, 0)}</td>
                    <td className="text-right font-mono">{formatNumber(s.total_cost_sar)}</td>
                    <td className="text-right">
                      {s.status === "IN_TRANSIT" && (
                        <button className="btn btn-success btn-sm" onClick={() => { setArrival(todayISO()); setReceiving(s); }}>
                          <Truck size={14} /> Received
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
      <ShipmentModal open={creating} onClose={() => setCreating(false)} onDone={() => { setCreating(false); void refreshInventory(); }} />
      <ConfirmDialog open={!!receiving} tone="primary" title={`Receive ${receiving?.batch_number ?? ""}`} confirmLabel="Mark as received"
        message={<>
          The unsold dozens of this shipment move from In Transit to KSA Ready.
          <span className="mt-3 block"><TextInput label="Arrival date" type="date" value={arrival} onChange={setArrival} max={todayISO()} /></span>
        </>}
        onCancel={() => setReceiving(null)}
        onConfirm={async () => {
          if (!receiving) return;
          try {
            await InventoryAPI.receiveShipment(receiving.id, arrival);
            toast.success("Shipment received", receiving.batch_number);
            setReceiving(null);
            void refreshInventory();
          } catch (e) { toast.error("Could not receive shipment", errorMessage(e)); }
        }} />
    </Card>
  );
}

function ShipmentModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: company } = useCompany();
  const { data: variants } = useVariants();
  const [lines, setLines] = useState<{ variant_id: string; quantity: string }[]>([{ variant_id: "", quantity: "" }]);
  const [cost, setCost] = useState<string>("");
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const byId = useMemo(() => new Map((variants?.results ?? []).map((v) => [v.id, v])), [variants]);
  const effectiveCost = cost === "" ? company?.default_shipment_cost_per_dozen_sar ?? 0 : Number(cost);
  const totalDozens = lines.reduce((t, l) => t + (Number(l.quantity) || 0), 0);
  const problems = lines.map((l) => {
    const v = byId.get(l.variant_id);
    if (!v || !l.quantity) return null;
    return Number(l.quantity) > v.stock_pk ? `Only ${v.stock_pk} dz ready in Pakistan` : null;
  });
  const valid = lines.every((l) => l.variant_id && Number(l.quantity) >= 1 && Number.isInteger(Number(l.quantity))) && problems.every((p) => !p);

  const submit = async () => {
    setBusy(true);
    try {
      const s = await InventoryAPI.dispatchShipment({
        items: lines.map((l) => ({ variant_id: l.variant_id, quantity_dozens: Number(l.quantity) })),
        shipment_cost_per_dozen_sar: cost === "" ? null : Number(cost), departure_date: date, notes,
      });
      toast.success("Shipment dispatched", `${s.batch_number} · ${s.total_dozens} dz`);
      setLines([{ variant_id: "", quantity: "" }]); setCost(""); setNotes("");
      onDone();
    } catch (e) { toast.error("Could not dispatch shipment", errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Dispatch shipment to KSA" size="lg" footer={<>
      <span className="mr-auto self-center text-xs" style={{ color: "var(--text-tertiary)" }}>
        {totalDozens} dz · transport {formatMoney(totalDozens * effectiveCost, "SAR")}
      </span>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={!valid || busy} onClick={submit}>Dispatch</button>
    </>}>
      <div className="space-y-3">
        {lines.map((line, i) => (
          <div key={i} className="grid grid-cols-[1fr_110px_auto] items-end gap-2">
            <VariantSelect label={i === 0 ? "Product variant (Pakistan stock)" : " "} value={line.variant_id}
              filter={(v) => v.stock_pk > 0 || v.id === line.variant_id}
              onChange={(id) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, variant_id: id } : l)))} />
            <TextInput label={i === 0 ? "Dozens" : " "} type="number" min={1} step={1} value={line.quantity}
              onChange={(q) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, quantity: q } : l)))} />
            <button className="btn btn-ghost btn-sm mb-0.5" disabled={lines.length === 1}
              onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove line">✕</button>
            {problems[i] && <p className="field-error col-span-3 -mt-2">{problems[i]}</p>}
          </div>
        ))}
        <button className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, { variant_id: "", quantity: "" }])}>
          <Plus size={14} /> Add line
        </button>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput label="Transport cost (SAR per dozen)" type="number" min={0} step="0.01" value={cost} onChange={setCost}
          placeholder={company ? String(company.default_shipment_cost_per_dozen_sar) : ""}
          hint="Leave empty to use the default from Settings. The rate is locked onto this shipment." />
        <TextInput label="Departure date" type="date" value={date} onChange={setDate} max={todayISO()} />
      </div>
      <div className="mt-4"><TextArea label="Notes" value={notes} onChange={setNotes} rows={2} /></div>
    </Modal>
  );
}

/* ── Movements ────────────────────────────────────────── */
function MovementsTab() {
  const [location, setLocation] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, isLoading } = useMovements({ location, movement_type: type, page });
  return (
    <Card padded={false}>
      <div className="flex flex-wrap gap-3 p-5">
        <select className="input-field input-sm w-44" value={location} onChange={(e) => { setLocation(e.target.value); setPage(1); }} aria-label="Location">
          <option value="">All locations</option><option value="PK">Pakistan</option><option value="TRANSIT">In transit</option><option value="KSA">KSA</option>
        </select>
        <select className="input-field input-sm w-56" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Movement type">
          <option value="">All movement types</option>
          {["PRODUCTION", "SALE", "SHIPMENT_OUT", "SHIPMENT_IN", "CANCELLATION", "RETURN", "PURCHASE", "DAMAGE", "ADJUSTMENT", "PRODUCTION_VOID"]
            .map((t) => <option key={t} value={t}>{t.replace("_", " ").toLowerCase()}</option>)}
        </select>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No stock movements yet" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>When</th><th>Product</th><th>Type</th><th>Location</th><th className="text-right">Change</th>
                <th className="text-right">Before → After</th><th>Notes</th><th>By</th></tr></thead>
              <tbody>
                {data.results.map((m) => (
                  <tr key={m.id}>
                    <td>{formatDateTime(m.created_at)}</td>
                    <td>{m.product_name}<span className="block text-xs text-muted">{m.variant_sku}</span></td>
                    <td>{m.movement_type_display}</td>
                    <td>{m.location}</td>
                    <td className={`text-right font-mono ${m.quantity > 0 ? "text-pos" : "text-neg"}`}>{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
                    <td className="text-right font-mono">{m.stock_before} → {m.stock_after}</td>
                    <td className="max-w-[240px] truncate" title={m.notes}>{m.notes}</td>
                    <td>{m.created_by_name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {data && <div className="px-5 pb-4"><Pager page={page} count={data.count} pageSize={50} onPage={setPage} /></div>}
    </Card>
  );
}

/* ── Raw materials ────────────────────────────────────── */
function MaterialsTab() {
  const toast = useToast();
  const { data, error, isLoading, mutate: reload } = useMaterials();
  const [editing, setEditing] = useState<Partial<RawMaterial> | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      const payload = { name: editing.name, unit: editing.unit, unit_cost: Number(editing.unit_cost ?? 0),
        current_stock: Number(editing.current_stock ?? 0), min_stock_threshold: Number(editing.min_stock_threshold ?? 0),
        supplier_name: editing.supplier_name ?? "", supplier_contact: editing.supplier_contact ?? "" };
      if (editing.id) await InventoryAPI.updateMaterial(editing.id, payload);
      else await InventoryAPI.createMaterial(payload);
      toast.success("Material saved");
      setEditing(null);
      void reload();
    } catch (e) { toast.error("Could not save material", errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Card padded={false}>
      <div className="flex justify-between gap-3 p-5">
        <p className="text-sm text-muted">Material stock increases automatically when a supplier purchase is linked to it in Finance.</p>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing({ unit: "piece", unit_cost: 0, current_stock: 0, min_stock_threshold: 10 })}>
          <Plus size={14} /> New material
        </button>
      </div>
      {error ? <div className="p-5"><ErrorState error={error} /></div> : isLoading && !data ? <Spinner />
        : !data?.results.length ? <EmptyState title="No raw materials" /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Material</th><th>Unit</th><th className="text-right">Unit cost (PKR)</th><th className="text-right">In stock</th>
                <th>Supplier</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.results.map((m) => (
                  <tr key={m.id}>
                    <td className="font-medium">{m.name}</td><td>{m.unit}</td>
                    <td className="text-right font-mono">{formatNumber(m.unit_cost)}</td>
                    <td className="text-right font-mono">{formatNumber(m.current_stock)}</td>
                    <td>{m.supplier_name || "—"}</td>
                    <td>{m.is_low_stock ? <Badge tone="rose">Low</Badge> : <Badge tone="emerald">OK</Badge>}</td>
                    <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(m)}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit material" : "New material"} footer={<>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={!editing?.name || busy} onClick={save}>Save</button>
      </>}>
        {editing && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextInput label="Name" value={editing.name ?? ""} onChange={(v) => setEditing({ ...editing, name: v })} required />
            <TextInput label="Unit" value={editing.unit ?? ""} onChange={(v) => setEditing({ ...editing, unit: v })} />
            <TextInput label="Unit cost (PKR)" type="number" min={0} step="0.01" value={editing.unit_cost ?? 0} onChange={(v) => setEditing({ ...editing, unit_cost: Number(v) })} />
            <TextInput label="Current stock" type="number" min={0} step="0.01" value={editing.current_stock ?? 0} onChange={(v) => setEditing({ ...editing, current_stock: Number(v) })} />
            <TextInput label="Low-stock threshold" type="number" min={0} step="0.01" value={editing.min_stock_threshold ?? 0} onChange={(v) => setEditing({ ...editing, min_stock_threshold: Number(v) })} />
            <TextInput label="Supplier name" value={editing.supplier_name ?? ""} onChange={(v) => setEditing({ ...editing, supplier_name: v })} />
          </div>
        )}
      </Modal>
    </Card>
  );
}

