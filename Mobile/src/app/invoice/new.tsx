import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";

import { Button, Card, ErrorBox, Field, Loading, Notice, Screen, Select, Toggle, styles } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { money, parseAmount } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { AllocationPreview, Contact, OrderDetail, Paginated, Variant } from "@/lib/types";
import { useApi } from "@/lib/use-api";

interface Line { variant: string; qty: string; price: string }

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function NewInvoice() {
  const router = useRouter();
  const buyers = useApi<Paginated<Contact>>("/records/contacts/?type=BUYER&page_size=500");
  const variants = useApi<Paginated<Variant>>("/inventory/variants/?page_size=500");
  const [buyer, setBuyer] = useState("");
  const [lines, setLines] = useState<Line[]>([{ variant: "", qty: "", price: "" }]);
  const [upfront, setUpfront] = useState("");
  const [smartSkip, setSmartSkip] = useState(true);
  const [preview, setPreview] = useState<{ key: string; rows: AllocationPreview[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);

  const byId = useMemo(() => new Map((variants.data?.results ?? []).map((v) => [v.id, v])), [variants.data]);
  const options = (variants.data?.results ?? []).filter((v) => v.stock_quantity > 0).map((v) => ({
    value: v.id, label: `${v.product_name} ${v.size}/${v.color}`, detail: `${v.sku} · PK ${v.stock_pk} · Transit ${v.stock_transit} · KSA ${v.stock_ksa}`,
  }));
  const valid = lines.every((l) => l.variant && /^\d+$/.test(l.qty) && Number(l.qty) > 0 && (l.price === "" || !Number.isNaN(parseAmount(l.price))));
  const total = lines.reduce((t, l) => t + (Number(l.qty) || 0) * (l.price === "" ? byId.get(l.variant)?.effective_price ?? 0 : parseAmount(l.price) || 0), 0);
  const upfrontValue = upfront === "" ? 0 : parseAmount(upfront);
  const lineKey = JSON.stringify([lines.map((l) => [l.variant, l.qty]), smartSkip]);

  useEffect(() => {
    if (!valid) return;
    const t = setTimeout(async () => {
      try {
        const rows = await api.post<AllocationPreview[]>("/orders/preview-allocation/", {
          items: lines.map((l) => ({ variant_id: l.variant, quantity: Number(l.qty) })), allow_smart_skip: smartSkip });
        setPreview({ key: lineKey, rows });
      } catch {
        setPreview(null);
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey]);
  const rows = preview?.key === lineKey ? preview.rows : null;
  const shortfall = rows?.some((r) => r.shortfall > 0);

  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const order = await api.post<OrderDetail>("/orders/create/", {
        buyer_id: buyer, allow_smart_skip: smartSkip, upfront_payment: upfrontValue, idempotency_key: key,
        items: lines.map((l) => ({ variant_id: l.variant, quantity: Number(l.qty), unit_price: l.price === "" ? null : parseAmount(l.price) })),
      });
      router.replace(`/invoice/${order.id}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!buyers.data || !variants.data) return <Screen>{buyers.error || variants.error ? <ErrorBox message={buyers.error ?? variants.error ?? ""} /> : <Loading />}</Screen>;

  return (
    <Screen>
      <Select label="Buyer" value={buyer} onChange={setBuyer}
        options={buyers.data.results.map((b) => ({ value: b.id, label: b.full_name, detail: `Outstanding ${money(b.ledger.balance, "SAR")}` }))} />
      {lines.map((l, i) => {
        const r = rows?.find((x) => x.variant_id === l.variant);
        return (
          <Card key={i} title={`Item ${i + 1}`} right={lines.length > 1 ? <Text style={{ color: colors.rose }} onPress={() => setLines((ls) => ls.filter((_, j) => j !== i))}>Remove</Text> : undefined}>
            <Select label="Product variant" value={l.variant} options={options} onChange={(v) => setLine(i, { variant: v })} />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}><Field label="Dozens" value={l.qty} onChangeText={(v) => setLine(i, { qty: v })} keyboardType="number-pad" /></View>
              <View style={{ flex: 1 }}><Field label="Price SAR/dz" value={l.price} onChangeText={(v) => setLine(i, { price: v })} keyboardType="decimal-pad"
                placeholder={l.variant ? String(byId.get(l.variant)?.effective_price ?? "") : ""} /></View>
            </View>
            {r ? (
              <Text style={[styles.muted, r.shortfall ? { color: colors.rose } : null]}>
                {r.shortfall ? `Short by ${r.shortfall} dz. ` : ""}KSA {r.from_ksa} · Transit {r.from_transit} · Pakistan {r.from_pk}{r.smart_skip ? " · Smart Skip" : ""}
              </Text>
            ) : null}
          </Card>
        );
      })}
      <Button label="Add item" variant="ghost" icon="add" onPress={() => setLines((ls) => [...ls, { variant: "", qty: "", price: "" }])} />
      <Toggle label="Smart Skip" hint="If KSA stock is short, use In Transit then Pakistan stock." value={smartSkip} onChange={setSmartSkip} />
      <Field label="Upfront payment (SAR)" value={upfront} onChangeText={setUpfront} keyboardType="decimal-pad"
        error={upfront && (Number.isNaN(upfrontValue) || upfrontValue > total) ? "Must be a valid amount not above the total." : null} />
      <Notice text={`Invoice total ${money(total, "SAR")}`} />
      {error ? <ErrorBox message={error} /> : null}
      <Button label="Create invoice" onPress={submit} loading={busy}
        disabled={!buyer || !valid || !!shortfall || Number.isNaN(upfrontValue) || upfrontValue > total} />
    </Screen>
  );
}
