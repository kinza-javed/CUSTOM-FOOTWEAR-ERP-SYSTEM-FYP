import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { Card, ErrorBox, Loading, Row, Screen, Stat, styles } from "@/components/ui";
import { money, num } from "@/lib/format";
import type { Product } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: p, error, loading, reload } = useApi<Product>(`/inventory/products/${id}/`);
  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <Stack.Screen options={{ title: p?.name ?? "Product" }} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!p ? (!error ? <Loading /> : null) : (
        <>
          <View style={styles.grid}>
            <Stat label="Pakistan" value={`${p.stock_pk} dz`} tone="emerald" />
            <Stat label="In transit" value={`${p.stock_transit} dz`} tone="blue" />
            <Stat label="KSA" value={`${p.stock_ksa} dz`} tone="violet" />
            <Stat label="Uppers available" value={`${num(p.upper_pool_dozens)} dz`} tone="amber" />
          </View>
          <Card title="Pricing (per dozen)">
            <Row title="Wholesale price" right={money(p.wholesale_price, "SAR")} />
            <Row title="Standard cost" right={money(p.total_cost, "PKR")} />
            <Row title="Profit" right={money(p.profit_per_dozen_pkr, "PKR")} rightTone={(p.profit_per_dozen_pkr ?? 0) >= 0 ? "emerald" : "rose"} />
          </Card>
          <Card title={`Variants (${p.variants.length})`}>
            {p.variants.map((v) => (
              <Row key={v.id} title={`${v.size} / ${v.color}${v.shoe_model ? ` / ${v.shoe_model}` : ""}`} subtitle={v.sku}
                right={`${v.stock_quantity} dz`} rightSub={`PK ${v.stock_pk} · T ${v.stock_transit} · KSA ${v.stock_ksa}`} />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
