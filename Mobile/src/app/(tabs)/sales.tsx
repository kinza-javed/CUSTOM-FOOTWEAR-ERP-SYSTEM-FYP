import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";

import { Button, Card, Empty, ErrorBox, Field, Loading, Row, Screen } from "@/components/ui";
import { query } from "@/lib/api";
import { date, money } from "@/lib/format";
import type { Paginated, Order } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const FILTERS = [
  { key: "", label: "All" }, { key: "UNPAID", label: "Unpaid" }, { key: "PARTIAL", label: "Partial" }, { key: "PAID", label: "Paid" },
];

export default function Sales() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [payment, setPayment] = useState("");
  const { data, error, loading, reload } = useApi<Paginated<Order>>(query("/orders/", { search, payment_status: payment, page_size: 50 }));
  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <Button label="New invoice" icon="add" onPress={() => router.push("/invoice/new")} />
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Invoice # or buyer" autoCapitalize="none" />
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map((f) => <Button key={f.key} label={f.label} variant={payment === f.key ? "primary" : "ghost"} onPress={() => setPayment(f.key)} />)}
      </ScrollView>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <Card>
        {!data ? (!error ? <Loading /> : null) : data.results.length === 0 ? <Empty text="No invoices." /> : data.results.map((o) => (
            <Row key={o.id} title={`${o.order_number} · ${o.buyer_name}`} subtitle={`${date(o.order_date)} · ${o.total_quantity} dz · ${o.status.toLowerCase()}${o.smart_skip_applied ? " · Smart Skip" : ""}`}
              right={money(o.total_amount, o.currency)} rightSub={o.balance_due > 0 ? `${money(o.balance_due, o.currency)} due` : "paid"}
              rightTone={o.is_overdue ? "rose" : undefined} onPress={() => router.push(`/invoice/${o.id}`)} />
        ))}
      </Card>
    </Screen>
  );
}
