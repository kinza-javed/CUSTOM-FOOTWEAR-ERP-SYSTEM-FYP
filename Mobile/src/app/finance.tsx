import { useState } from "react";
import { ScrollView, View } from "react-native";

import { Button, Card, ErrorBox, Loading, Notice, Row, Screen, Stat, styles } from "@/components/ui";
import { money, num } from "@/lib/format";
import type { ProfitLoss } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const PERIODS = [{ key: "month", label: "30 days" }, { key: "quarter", label: "90 days" }, { key: "year", label: "12 months" }, { key: "all", label: "All" }];

export default function Finance() {
  const [period, setPeriod] = useState("month");
  const { data: pl, error, loading, reload } = useApi<ProfitLoss>(`/finance/profit-loss/?period=${period}`);
  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {PERIODS.map((p) => <Button key={p.key} label={p.label} variant={period === p.key ? "primary" : "ghost"} onPress={() => setPeriod(p.key)} />)}
      </ScrollView>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!pl ? (!error ? <Loading /> : null) : (
        <>
          {!pl.rate_configured ? <Notice tone="amber" text="Set the SAR → PKR exchange rate in the web app to combine SAR sales with PKR costs." /> : null}
          <View style={styles.grid}>
            <Stat label="Revenue" value={money(pl.revenue_sar, "SAR")} hint={`${pl.orders_count} invoices · ${num(pl.dozens_sold)} dz`} />
            <Stat label="Net profit" value={money(pl.net_profit_pkr, "PKR")} tone={(pl.net_profit_pkr ?? 0) >= 0 ? "emerald" : "rose"}
              hint={pl.net_margin_percent !== null ? `${pl.net_margin_percent}% margin` : undefined} />
          </View>
          <Card title="Costs">
            {pl.costs.map((c) => <Row key={c.key} title={c.label} subtitle={money(c.amount, c.currency)} right={money(c.amount_pkr, "PKR")} />)}
            <Row title="Total costs" right={money(pl.total_costs_pkr, "PKR")} />
          </Card>
        </>
      )}
    </Screen>
  );
}
