import { useRouter } from "expo-router";
import { useState } from "react";

import { Button, ErrorBox, Field, Loading, Notice, Screen, Select } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { money, parseAmount, todayISO } from "@/lib/format";
import type { Contact, Operation, Paginated, Variant } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function LogProduction() {
  const router = useRouter();
  const workers = useApi<Paginated<Contact>>("/records/contacts/?type=WORKER&worker_is_active=true&page_size=500");
  const ops = useApi<Operation[]>("/production/operations/");
  const variants = useApi<Paginated<Variant>>("/inventory/variants/?page_size=500");
  const [worker, setWorker] = useState("");
  const [operation, setOperation] = useState("");
  const [variant, setVariant] = useState("");
  const [qty, setQty] = useState("");
  const [rate, setRate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!workers.data || !ops.data || !variants.data) {
    const err = workers.error ?? ops.error ?? variants.error;
    return <Screen>{err ? <ErrorBox message={err} /> : <Loading />}</Screen>;
  }
  const op = ops.data.find((o) => o.id === operation);
  const quantity = parseAmount(qty);
  const rateValue = rate === "" ? op?.default_rate_per_dozen ?? 0 : parseAmount(rate);
  const wholeNeeded = op?.is_final_step && !Number.isNaN(quantity) && !Number.isInteger(quantity);
  const effect = op ? (op.is_upper_creator ? "Adds to the upper pool." : op.is_upper_consumer ? "Uses uppers from the pool."
    : op.is_final_step ? "Adds finished dozens to Pakistan stock." : "Only the worker's earnings change.") : "";

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post("/production/logs/", { worker, operation, product_variant: variant, quantity_dozens: quantity,
        rate_per_dozen: rate === "" ? undefined : rateValue, date: todayISO() });
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Select label="Worker" value={worker} onChange={setWorker} options={workers.data.results.map((w) => ({ value: w.id, label: w.full_name, detail: w.worker_role }))} />
      <Select label="Operation" value={operation} onChange={(v) => { setOperation(v); setRate(""); }} options={ops.data.map((o) => ({ value: o.id, label: o.name }))} />
      <Select label="Product variant" value={variant} onChange={setVariant}
        options={variants.data.results.map((v) => ({ value: v.id, label: `${v.product_name} ${v.size}/${v.color}`, detail: v.sku }))} />
      <Field label="Quantity (dozens)" value={qty} onChangeText={setQty} keyboardType="decimal-pad"
        error={wholeNeeded ? "Finishing must be whole dozens." : qty && Number.isNaN(quantity) ? "Enter a number." : null} />
      <Field label="Rate (PKR per dozen)" value={rate} onChangeText={setRate} keyboardType="decimal-pad"
        placeholder={op ? String(op.default_rate_per_dozen) : ""} hint="Empty uses the operation's default rate." />
      {op ? <Notice text={`${effect} Worker earns ${money((Number.isNaN(quantity) ? 0 : quantity) * (rateValue || 0), "PKR")}.`} /> : null}
      {error ? <ErrorBox message={error} /> : null}
      <Button label="Save" onPress={submit} loading={busy}
        disabled={!worker || !operation || !variant || Number.isNaN(quantity) || quantity <= 0 || !!wholeNeeded || Number.isNaN(rateValue)} />
    </Screen>
  );
}
