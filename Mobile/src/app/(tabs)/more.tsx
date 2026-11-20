import { useRouter } from "expo-router";
import { Text } from "react-native";

import { Button, Card, Row, Screen, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getApiUrl } from "@/lib/config";

export default function More() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  return (
    <Screen>
      <Card title="Modules">
        <Row title="Directory & ledgers" subtitle="Buyers, workers, salesmen, suppliers" onPress={() => router.push("/contacts")} />
        <Row title="Profit & loss" subtitle="Revenue against every cost source" onPress={() => router.push("/finance")} />
      </Card>
      <Card title="Account">
        <Text style={styles.rowTitle}>{user?.full_name}</Text>
        <Text style={styles.muted}>{user?.email} · {user?.role_display}</Text>
        <Text style={[styles.muted, { marginTop: 8 }]}>Server: {getApiUrl()}</Text>
        <Text style={[styles.muted, { marginTop: 8 }]}>Shipments, settings, user management and reports are available in the web app.</Text>
      </Card>
      <Button label="Sign out" variant="danger" icon="log-out-outline" onPress={() => void signOut()} />
    </Screen>
  );
}
