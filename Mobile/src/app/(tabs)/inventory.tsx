import { useRouter } from "expo-router";
import { useState } from "react";

import { Card, Empty, ErrorBox, Field, Loading, Row, Screen } from "@/components/ui";
import { query } from "@/lib/api";
import type { Paginated, Product } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function Inventory() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const { data, error, loading, reload } = useApi<Paginated<Product>>(query("/inventory/products/", { search, page_size: 200 }));
  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Product or SKU" autoCapitalize="none" />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <Card>
        {!data ? (!error ? <Loading /> : null) : data.results.length === 0 ? <Empty text="No products." /> : data.results.map((p) => (
            <Row key={p.id} title={p.name} subtitle={`${p.category_name} · PK ${p.stock_pk} · Transit ${p.stock_transit} · KSA ${p.stock_ksa}${p.is_low_stock ? " · LOW STOCK" : ""}`}
              right={`${p.total_stock} dz`} rightTone={p.is_low_stock ? "rose" : undefined} onPress={() => router.push(`/product/${p.id}`)} />
        ))}
      </Card>
    </Screen>
  );
}
