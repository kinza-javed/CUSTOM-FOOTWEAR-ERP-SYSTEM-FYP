import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Badge, Button, Card, ErrorBox, Field, Loading, Row, Screen, Select, Stat, styles } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { date, money, parseAmount, todayISO } from "@/lib/format";
import type { OrderDetail } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const METHODS = [
  { value: "CASH", label: "Cash" }, { value: "BANK", label: "Bank transfer" }, { value: "JAZZCASH", label: "JazzCash" },
  { value: "EASYPAISA", label: "Easypaisa" }, { value: "CHEQUE", label: "Cheque" }, { value: "OTHER", label: "Other" },
];
const WHERE: Record<string, string> = { KSA: "KSA", TRANSIT: "In transit", PK: "Pakistan" };

export default function InvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: o, error, loading, reload } = useApi<OrderDetail>(`/orders/${id}/`);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const value = parseAmount(amount);
  const active = o && ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].includes(o.status);

  const pay = async () => {
    if (!o) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.post(`/orders/${o.id}/payments/`, { amount: value, payment_method: method, payment_date: todayISO() });
      setAmount("");
      await reload();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <Stack.Screen options={{ title: o?.order_number ?? "Invoice" }} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!o ? (!error ? <Loading /> : null) : (
        <>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <Badge label={o.status.toLowerCase()} tone="blue" />
            <Badge label={o.payment_status.toLowerCase()} tone={o.payment_status === "PAID" ? "emerald" : "amber"} />
            {o.smart_skip_applied ? <Badge label="Smart Skip" tone="violet" /> : null}
          </View>
          <Row title={o.buyer_name} subtitle={`Invoice ${date(o.order_date)} · due ${date(o.due_date)}`} />
          <View style={styles.grid}>
            <Stat label="Total" value={money(o.total_amount, o.currency)} />
            <Stat label="Balance due" value={money(o.balance_due, o.currency)} tone={o.balance_due > 0 ? "rose" : "emerald"} />
          </View>
          <Card title="Items">
            {o.items.map((it) => (
              <Row key={it.id} title={`${it.product_name} ${it.size}/${it.color}`}
                subtitle={`${it.quantity} dz × ${money(it.unit_price, o.currency)} · from ${it.allocations.map((a) => `${WHERE[a.location]} ${a.quantity}`).join(", ")}`}
                right={money(it.line_total, o.currency)} />
            ))}
          </Card>
          <Card title="Payments">
            {o.payments.length === 0 ? <Row title="No payments yet" /> : o.payments.map((p) => (
              <Row key={p.id} title={date(p.payment_date)} subtitle={p.payment_method.toLowerCase()} right={money(p.amount, o.currency)} />
            ))}
          </Card>
          {active && o.balance_due > 0 && (
            <Card title="Record payment">
              <Field label={`Amount (${o.currency})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad"
                error={amount && (Number.isNaN(value) || value <= 0 || value > o.balance_due) ? `Enter 0.01 – ${o.balance_due}` : null} />
              <Select label="Method" value={method} options={METHODS} onChange={setMethod} />
              {msg ? <ErrorBox message={msg} /> : null}
              <Button label="Save payment" onPress={pay} loading={busy}
                disabled={Number.isNaN(value) || value <= 0 || value > o.balance_due} />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
