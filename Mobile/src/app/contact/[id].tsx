import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Button, Card, Empty, ErrorBox, Field, Loading, Row, Screen, Stat, Toggle, styles } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { date, money, parseAmount, todayISO } from "@/lib/format";
import type { Contact, Statement } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function ContactScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const contact = useApi<Contact>(`/records/contacts/${id}/`);
  const statement = useApi<Statement>(`/records/contacts/${id}/statement/`);
  const [amount, setAmount] = useState("");
  const [advance, setAdvance] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = contact.data;
  const value = parseAmount(amount);

  const reload = async () => { await Promise.all([contact.reload(), statement.reload()]); };

  const pay = async () => {
    if (!c) return;
    setBusy(true);
    setError(null);
    try {
      if (c.contact_type === "WORKER") {
        await api.post("/production/payments/", { worker: c.id, amount: value, date: todayISO(), is_advance: advance });
      } else if (c.contact_type === "BUYER") {
        await api.post(`/records/contacts/${c.id}/receive-payment/`, { amount: value, payment_date: todayISO() });
      } else if (c.contact_type === "SALESMAN") {
        await api.post("/finance/salesman-entries/", { salesman: c.id, entry_type: "PAYMENT", amount: value, entry_date: todayISO() });
      } else {
        await api.post("/finance/supplier-payments/", { supplier: c.id, amount: value, payment_date: todayISO() });
      }
      setAmount("");
      await reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const cur = c?.ledger.currency ?? "PKR";
  const buyer = c?.contact_type === "BUYER";
  const amountInvalid = Number.isNaN(value) || value <= 0 || (buyer && value > (c?.ledger.balance ?? 0));

  return (
    <Screen refreshing={contact.loading} onRefresh={reload}>
      <Stack.Screen options={{ title: c?.full_name ?? "Account" }} />
      {contact.error ? <ErrorBox message={contact.error} onRetry={reload} /> : null}
      {!c ? (!contact.error ? <Loading /> : null) : (
        <>
          <Row title={c.full_name} subtitle={[c.contact_type_display, c.company_name, c.city, c.phone_primary].filter(Boolean).join(" · ")} />
          <View style={styles.grid}>
            <Stat label={buyer ? "Billed" : "Charged"} value={money(c.ledger.charged, cur)} />
            <Stat label="Paid" value={money(c.ledger.paid, cur)} tone="emerald" />
            <Stat label="Balance" value={money(c.ledger.balance, cur)} tone={c.ledger.balance === 0 ? "emerald" : "rose"}
              hint={c.ledger.balance === 0 ? "settled" : buyer ? (c.ledger.balance > 0 ? "owes us" : "credit") : (c.ledger.balance > 0 ? "we owe" : "advance")} />
          </View>
          <Card title={buyer ? "Receive payment" : "Pay"}>
            <Field label={`Amount (${cur})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad"
              hint={buyer ? "Applied to the oldest unpaid invoices first." : undefined} />
            {c.contact_type === "WORKER" ? <Toggle label="This is an advance" value={advance} onChange={setAdvance} /> : null}
            {error ? <ErrorBox message={error} /> : null}
            <Button label="Save" onPress={pay} loading={busy} disabled={amountInvalid || (buyer && c.ledger.balance <= 0)} />
          </Card>
          <Card title="Statement">
            {!statement.data ? <Loading /> : statement.data.entries.length === 0 ? <Empty text="No transactions yet." />
              : [...statement.data.entries].reverse().slice(0, 50).map((e, i) => (
                <Row key={`${e.reference}-${i}`} title={e.description} subtitle={`${date(e.date)} · balance ${money(e.balance, cur)}`}
                  right={e.charge ? `+${money(e.charge, cur)}` : `−${money(e.payment, cur)}`} rightTone={e.charge ? undefined : "emerald"} />
              ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
