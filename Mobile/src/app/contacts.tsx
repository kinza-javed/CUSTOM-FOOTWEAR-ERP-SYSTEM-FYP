import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";

import { Button, Card, Empty, ErrorBox, Field, Loading, Row, Screen } from "@/components/ui";
import { query } from "@/lib/api";
import { money } from "@/lib/format";
import type { Contact, Paginated } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const TYPES = [
  { key: "", label: "All" }, { key: "BUYER", label: "Buyers" }, { key: "WORKER", label: "Workers" },
  { key: "SALESMAN", label: "Salesmen" }, { key: "SUPPLIER", label: "Suppliers" },
];

export default function Contacts() {
  const router = useRouter();
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const { data, error, loading, reload } = useApi<Paginated<Contact>>(query("/records/contacts/", { type, search, page_size: 500 }));
  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {TYPES.map((t) => <Button key={t.key} label={t.label} variant={type === t.key ? "primary" : "ghost"} onPress={() => setType(t.key)} />)}
      </ScrollView>
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name, phone or company" />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <Card>
        {!data ? (!error ? <Loading /> : null) : data.results.length === 0 ? <Empty text="No contacts." /> : data.results.map((c) => (
          <Row key={c.id} title={c.full_name} subtitle={[c.contact_type_display, c.company_name, c.city].filter(Boolean).join(" · ")}
            right={c.ledger.balance === 0 ? "Settled" : money(Math.abs(c.ledger.balance), c.ledger.currency)}
            rightSub={c.ledger.balance === 0 ? undefined : c.contact_type === "BUYER" ? (c.ledger.balance > 0 ? "owes us" : "credit") : (c.ledger.balance > 0 ? "we owe" : "advance")}
            rightTone={c.ledger.balance === 0 ? "emerald" : c.ledger.balance > 0 ? "rose" : "amber"}
            onPress={() => router.push(`/contact/${c.id}`)} />
        ))}
      </Card>
    </Screen>
  );
}
