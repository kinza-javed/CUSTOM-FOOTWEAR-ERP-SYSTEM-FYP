"use client";

import type { Contact, ContactType, Variant } from "@/lib/api-contracts";
import { useContacts, useVariants } from "@/lib/hooks";

import { SelectInput } from "./ui";

export function variantLabel(v: Variant, showStock = true) {
  const parts = [v.size, v.color, v.shoe_model].filter(Boolean).join(" / ");
  const stock = showStock ? ` · PK ${v.stock_pk} · Transit ${v.stock_transit} · KSA ${v.stock_ksa}` : "";
  return `${v.product_name ?? ""} — ${parts} (${v.sku})${stock}`;
}

/** Product-variant dropdown. `filter` can hide variants (e.g. without PK stock). */
export function VariantSelect({ label = "Product variant", value, onChange, filter, required, showStock = true, productId }: {
  label?: string; value: string; onChange: (id: string, variant?: Variant) => void; filter?: (v: Variant) => boolean;
  required?: boolean; showStock?: boolean; productId?: string;
}) {
  const { data, isLoading } = useVariants(productId ? { product: productId } : {});
  const variants = (data?.results ?? []).filter((v) => (filter ? filter(v) : true));
  return (
    <SelectInput label={label} value={value} required={required}
      placeholder={isLoading ? "Loading…" : variants.length ? "Select…" : "No matching variants"}
      options={variants.map((v) => ({ value: v.id, label: variantLabel(v, showStock) }))}
      onChange={(id) => onChange(id, variants.find((v) => v.id === id))} />
  );
}

export function ContactSelect({ type, label, value, onChange, required, filter }: {
  type: ContactType | ContactType[]; label: string; value: string; onChange: (id: string, c?: Contact) => void;
  required?: boolean; filter?: (c: Contact) => boolean;
}) {
  const types = Array.isArray(type) ? type : [type];
  const { data, isLoading } = useContacts(types.length === 1 ? types[0] : "");
  const contacts = (data?.results ?? []).filter((c) => types.includes(c.contact_type) && (filter ? filter(c) : true));
  return (
    <SelectInput label={label} value={value} required={required}
      placeholder={isLoading ? "Loading…" : contacts.length ? "Select…" : "None found — add one in Directory"}
      options={contacts.map((c) => ({ value: c.id, label: c.company_name ? `${c.full_name} (${c.company_name})` : c.full_name }))}
      onChange={(id) => onChange(id, contacts.find((c) => c.id === id))} />
  );
}

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK", label: "Bank transfer" },
  { value: "JAZZCASH", label: "JazzCash" },
  { value: "EASYPAISA", label: "Easypaisa" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];
