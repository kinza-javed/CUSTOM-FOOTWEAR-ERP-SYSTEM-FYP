import { useRouter } from "expo-router";
import { Text, View } from "react-native";

import { Card, ErrorBox, Loading, Notice, Row, Screen, Stat, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { money, num } from "@/lib/format";
import type { DashboardStats } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { colors } from "@/lib/theme";

export default function Dashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<DashboardStats>("/core/dashboard/stats/");

  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: "700" }}>Hello, {user?.first_name}</Text>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!data ? (!error ? <Loading /> : null) : (
        <>
          {!data.profit_last_30_days.rate_configured && <Notice tone="amber" text="Set the SAR → PKR exchange rate in the web app's Settings to see profit." />}
          <View style={styles.grid}>
            <Stat label="Sales · 30 days" value={money(data.sales.last_30_days_billed, "SAR")} hint={`${data.sales.last_30_days_invoices} invoices`} />
            <Stat label="Receivable" value={money(data.sales.outstanding, "SAR")} tone={data.sales.overdue_invoices ? "rose" : "emerald"}
              hint={`${data.sales.overdue_invoices} overdue`} />
            <Stat label="Net profit · 30 days" value={money(data.profit_last_30_days.net_profit_pkr, "PKR")}
              tone={(data.profit_last_30_days.net_profit_pkr ?? 0) >= 0 ? "emerald" : "rose"} />
            <Stat label="Stock" value={`${num(data.inventory.total_stock)} dz`} tone="violet"
              hint={`PK ${data.inventory.stock_pk} · Transit ${data.inventory.stock_transit} · KSA ${data.inventory.stock_ksa}`} />
          </View>
          <Card title={`Low stock (${data.inventory.low_stock_count})`}>
            {data.inventory.low_stock_items.length === 0 ? <Text style={styles.muted}>Every product is above its minimum.</Text>
              : data.inventory.low_stock_items.map((p) => (
                <Row key={p.id} title={p.name} right={`${p.stock} / ${p.threshold} dz`} rightTone="rose" onPress={() => router.push(`/product/${p.id}`)} />
              ))}
          </Card>
          <Card title="Recent activity">
            {data.recent_activity.length === 0 ? <Text style={styles.muted}>No activity yet.</Text>
              : data.recent_activity.map((a, i) => (
                <Row key={`${a.time}-${i}`} title={a.title} subtitle={a.detail}
                  right={a.currency === "dz" ? `${a.amount > 0 ? "+" : ""}${a.amount} dz` : money(a.amount, a.currency)} />
              ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
