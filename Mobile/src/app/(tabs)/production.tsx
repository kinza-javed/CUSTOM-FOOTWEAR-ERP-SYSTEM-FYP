import { useRouter } from "expo-router";

import { Button, Card, Empty, ErrorBox, Loading, Row, Screen } from "@/components/ui";
import { date, money, num } from "@/lib/format";
import type { Paginated, ProductionLog } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function Production() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Paginated<ProductionLog>>("/production/logs/?page_size=50");
  return (
    <Screen refreshing={loading} onRefresh={reload}>
      <Button label="Log production" icon="add" onPress={() => router.push("/production/new")} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      <Card title="Latest entries">
        {!data ? (!error ? <Loading /> : null) : data.results.length === 0 ? <Empty text="No production logged yet." /> : data.results.map((l) => (
          <Row key={l.id} title={`${l.worker_name} · ${l.operation_name}`}
            subtitle={`${date(l.date)} · ${l.product_name} ${l.size}/${l.color} · ${num(l.quantity_dozens)} dz × ${num(l.rate_per_dozen)}`}
            right={money(l.total_earned, "PKR")} onPress={() => router.push(`/contact/${l.worker}`)} />
        ))}
      </Card>
    </Screen>
  );
}
