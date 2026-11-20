import { useState } from "react";
import { Text, View } from "react-native";

import { Button, ErrorBox, Field, SafeScreen, Screen, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/api";
import { getApiUrl, saveApiUrl, validateApiUrl } from "@/lib/config";
import { colors } from "@/lib/theme";

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [server, setServer] = useState(getApiUrl());
  const [showServer, setShowServer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const serverError = validateApiUrl(server);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (server.trim().replace(/\/+$/, "") !== getApiUrl()) await saveApiUrl(server);
      await signIn(email, password);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeScreen>
      <Screen>
        <View style={{ marginTop: 48, marginBottom: 24 }}>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: "800" }}>Footwear ERP</Text>
          <Text style={styles.muted}>Sign in with the account created by your administrator.</Text>
        </View>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
          keyboardType="email-address" textContentType="username" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
          textContentType="password" onSubmitEditing={submit} />
        {showServer ? (
          <Field label="Server address" value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false}
            keyboardType="url" error={serverError} hint="Example: http://192.168.1.20:8000/api/v1" />
        ) : (
          <Text style={[styles.muted, { marginBottom: 12 }]} onPress={() => setShowServer(true)}>
            Server: {getApiUrl()}  ·  <Text style={{ color: colors.blue }}>Change</Text>
          </Text>
        )}
        {error ? <ErrorBox message={error} /> : null}
        <Button label="Sign in" onPress={submit} loading={busy} disabled={!email || !password || !!serverError} />
      </Screen>
    </SafeScreen>
  );
}
