"use client";

import { Archive, Pencil, Plus, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "swr";

import { useToast } from "@/components/toast";
import {
  Badge, Card, ConfirmDialog, EmptyState, ErrorState, Modal, PageHeader, SelectInput, Spinner, StatCard, TextArea, TextInput,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import type { Product, Variant } from "@/lib/api-contracts";
import { formatDate, formatDateTime, formatDozens, formatMoney, formatNumber } from "@/lib/currency";
import { useCategories, useMovements, useProduct, useProductionLogs } from "@/lib/hooks";
import { InventoryAPI } from "@/lib/inventory-api";

const refresh = () => mutate((key) => typeof key === "string" && (key.startsWith("/inventory/") || key.startsWith("/core/")));

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data: product, error, isLoading, mutate: reload } = useProduct(id);
  const { data: logs } = useProductionLogs({ product_variant__product: id, page_size: 10 });
  const { data: movements } = useMovements({ variant__product: id, page_size: 10 });
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [adjusting, setAdjusting] = useState<Variant | null>(null);
  const [archiving, setArchiving] = useState(false);

  if (isLoading && !product) return <Spinner />;
  if (error || !product) return <ErrorState error={error ?? new Error("Product not found.")} onRetry={() => reload()} />;

  return (
    <>
      <PageHeader back={{ href: "/dashboard/inventory", label: "Inventory" }} title={product.name}
        subtitle={`${product.category_name} · SKU prefix ${product.sku_prefix}`}
        actions={<>
          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}><Plus size={14} /> Add variant</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setArchiving(true)}><Archive size={14} /> Archive</button>
        </>} />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Pakistan ready" value={formatDozens(product.stock_pk)} tone="emerald" />
        <StatCard label="In transit" value={formatDozens(product.stock_transit)} tone="blue" />
        <StatCard label="KSA ready" value={formatDozens(product.stock_ksa)} tone="violet" />
        <StatCard label="Uppers available" value={formatDozens(product.upper_pool_dozens)} tone="amber" hint="Upper Making − Sole Fixing" />
        <StatCard label="Profit per dozen" value={formatMoney(product.profit_per_dozen_pkr, "PKR")}
          hint={product.profit_margin_percent !== null ? `${product.profit_margin_percent}% margin` : "Set the exchange rate"}
          tone={(product.profit_per_dozen_pkr ?? 0) >= 0 ? "emerald" : "rose"} />
      </div>

      <Card title="Variants" padded={false} className="mb-5">
        {product.variants.length === 0 ? <EmptyState title="No variants" action={<button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>Add variant</button>} /> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>SKU</th><th>Size</th><th>Colour</th><th>Model</th><th className="text-right">PK</th><th className="text-right">Transit</th>
                <th className="text-right">KSA</th><th className="text-right">Total</th><th className="text-right">Price (SAR/dz)</th><th /></tr></thead>
              <tbody>
                {product.variants.map((v) => (
                  <tr key={v.id}>
                    <td className="font-mono">{v.sku}</td><td>{v.size}</td>
                    <td><span className="inline-flex items-center gap-2">{v.color_hex && <span className="h-3 w-3 rounded-full" style={{ background: v.color_hex }} />}{v.color}</span></td>
                    <td>{v.shoe_model || "—"}</td>
                    <td className="text-right font-mono">{v.stock_pk}</td><td className="text-right font-mono">{v.stock_transit}</td>
                    <td className="text-right font-mono">{v.stock_ksa}</td><td className="text-right font-mono font-semibold">{v.stock_quantity}</td>
                    <td className="text-right font-mono">{formatNumber(v.effective_price)}{v.price_override !== null && <Badge tone="amber">override</Badge>}</td>
                    <td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setAdjusting(v)}><SlidersHorizontal size={14} /> Adjust</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Recent production" padded={false}>
          {!logs?.results.length ? <EmptyState title="No production logged" /> : (
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>Date</th><th>Worker</th><th>Operation</th><th>Variant</th><th className="text-right">Dozens</th></tr></thead>
              <tbody>{logs.results.map((l) => (
                <tr key={l.id}>
                  <td>{formatDate(l.date)}</td>
                  <td><Link className="link" href={`/dashboard/production/worker/${l.worker}`}>{l.worker_name}</Link></td>
                  <td>{l.operation_name}</td><td>{l.size}/{l.color}</td><td className="text-right font-mono">{l.quantity_dozens}</td>
                </tr>))}</tbody>
            </table></div>
          )}
        </Card>
        <Card title="Recent stock movements" padded={false}>
          {!movements?.results.length ? <EmptyState title="No movements" /> : (
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>When</th><th>Type</th><th>SKU</th><th>Loc.</th><th className="text-right">Change</th></tr></thead>
              <tbody>{movements.results.map((m) => (
                <tr key={m.id}>
                  <td>{formatDateTime(m.created_at)}</td><td>{m.movement_type_display}</td><td className="font-mono">{m.variant_sku}</td>
                  <td>{m.location}</td><td className={`text-right font-mono ${m.quantity > 0 ? "text-pos" : "text-neg"}`}>{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
                </tr>))}</tbody>
            </table></div>
          )}
        </Card>
      </div>

      <EditProductModal product={product} open={editing} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void refresh(); }} />
      <AddVariantModal productId={product.id} open={adding} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void refresh(); }} />
      <AdjustStockModal variant={adjusting} onClose={() => setAdjusting(null)} onSaved={() => { setAdjusting(null); void refresh(); }} />
      <ConfirmDialog open={archiving} title="Archive product" confirmLabel="Archive"
        message="The product and its variants are hidden from new invoices and production. History is kept."
        onCancel={() => setArchiving(false)}
        onConfirm={async () => {
          try {
            await InventoryAPI.archiveProduct(product.id);
            toast.success("Product archived");
            void refresh();
            router.replace("/dashboard/inventory");
          } catch (e) { toast.error("Could not archive", errorMessage(e)); setArchiving(false); }
        }} />
    </>
  );
}

function EditProductModal({ product, open, onClose, onSaved }: { product: Product; open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { data: categories } = useCategories();
  const [form, setForm] = useState(() => ({
    name: product.name, category: product.category, description: product.description,
    wholesale_price: String(product.wholesale_price), base_material_cost: String(product.base_material_cost),
    labor_cost: String(product.labor_cost), shipping_cost: String(product.shipping_cost),
    overhead_cost: String(product.overhead_cost), min_stock_threshold: String(product.min_stock_threshold),
  }));
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await InventoryAPI.updateProduct(product.id, {
        name: form.name, category: form.category, description: form.description,
        wholesale_price: Number(form.wholesale_price), base_material_cost: Number(form.base_material_cost),
        labor_cost: Number(form.labor_cost), shipping_cost: Number(form.shipping_cost),
        overhead_cost: Number(form.overhead_cost), min_stock_threshold: Number(form.min_stock_threshold),
      });
      toast.success("Product updated");
      onSaved();
    } catch (e) { toast.error("Could not save", errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Edit product" size="lg" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={busy || !form.name} onClick={save}>Save</button>
    </>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput label="Name" value={form.name} onChange={set("name")} required />
        <SelectInput label="Category" value={form.category} onChange={set("category")} options={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <TextInput label="Wholesale price (SAR per dozen)" type="number" min={0} step="0.01" value={form.wholesale_price} onChange={set("wholesale_price")} />
        <TextInput label="Material cost (PKR per dozen)" type="number" min={0} step="0.01" value={form.base_material_cost} onChange={set("base_material_cost")} />
        <TextInput label="Labour cost (PKR per dozen)" type="number" min={0} step="0.01" value={form.labor_cost} onChange={set("labor_cost")} />
        <TextInput label="Shipping cost (PKR per dozen)" type="number" min={0} step="0.01" value={form.shipping_cost} onChange={set("shipping_cost")} />
        <TextInput label="Overhead (PKR per dozen)" type="number" min={0} step="0.01" value={form.overhead_cost} onChange={set("overhead_cost")} />
        <TextInput label="Low-stock threshold (dozens)" type="number" min={0} value={form.min_stock_threshold} onChange={set("min_stock_threshold")} />
      </div>
      <div className="mt-4"><TextArea label="Description" value={form.description} onChange={set("description")} /></div>
    </Modal>
  );
}

function AddVariantModal({ productId, open, onClose, onSaved }: { productId: string; open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ size: "", color: "", color_hex: "", shoe_model: "" });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await InventoryAPI.createVariant({ product: productId, ...form });
      toast.success("Variant added");
      setForm({ size: "", color: "", color_hex: "", shoe_model: "" });
      onSaved();
    } catch (e) { toast.error("Could not add variant", errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add variant" size="sm" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={busy || !form.size || !form.color} onClick={save}>Add</button>
    </>}>
      <div className="grid grid-cols-2 gap-4">
        <TextInput label="Size" value={form.size} onChange={(v) => setForm({ ...form, size: v })} required />
        <TextInput label="Colour" value={form.color} onChange={(v) => setForm({ ...form, color: v })} required />
        <TextInput label="Colour hex" value={form.color_hex} onChange={(v) => setForm({ ...form, color_hex: v })} placeholder="#1A1A1A" />
        <TextInput label="Model" value={form.shoe_model} onChange={(v) => setForm({ ...form, shoe_model: v })} />
      </div>
    </Modal>
  );
}

function AdjustStockModal({ variant, onClose, onSaved }: { variant: Variant | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ reason: "PURCHASE", location: "PK", quantity: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const sign = form.reason === "DAMAGE" ? -1 : 1;
  const save = async () => {
    if (!variant) return;
    setBusy(true);
    try {
      const qty = form.reason === "ADJUSTMENT" ? Number(form.quantity) : sign * Math.abs(Number(form.quantity));
      await InventoryAPI.adjustStock(variant.id, { quantity: qty, reason: form.reason, location: form.location as "PK" | "KSA", notes: form.notes });
      toast.success("Stock updated");
      setForm({ reason: "PURCHASE", location: "PK", quantity: "", notes: "" });
      onSaved();
    } catch (e) { toast.error("Could not adjust stock", errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!variant} onClose={onClose} title={`Adjust stock — ${variant?.sku ?? ""}`} size="sm" footer={<>
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary btn-sm" disabled={busy || !form.quantity || Number(form.quantity) === 0 || (form.reason === "ADJUSTMENT" && !form.notes.trim())} onClick={save}>Save</button>
    </>}>
      <div className="space-y-4">
        <SelectInput label="Reason" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} options={[
          { value: "PURCHASE", label: "Purchased finished goods (+)" }, { value: "RETURN", label: "Returned by buyer (+)" },
          { value: "DAMAGE", label: "Damaged / lost (−)" }, { value: "ADJUSTMENT", label: "Stock-count correction (±)" },
        ]} />
        <SelectInput label="Location" value={form.location} onChange={(v) => setForm({ ...form, location: v })}
          options={[{ value: "PK", label: `Pakistan (now ${variant?.stock_pk ?? 0} dz)` }, { value: "KSA", label: `KSA (now ${variant?.stock_ksa ?? 0} dz)` }]}
          hint="In-transit stock only changes through shipments." />
        <TextInput label={form.reason === "ADJUSTMENT" ? "Change in dozens (use − to reduce)" : "Dozens"} type="number" step={1}
          value={form.quantity} onChange={(v) => setForm({ ...form, quantity: v })} required />
        <TextArea label={form.reason === "ADJUSTMENT" ? "Reason (required)" : "Notes"} value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={2} />
      </div>
    </Modal>
  );
}
