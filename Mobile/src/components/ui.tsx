import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text,
  TextInput, View, type TextInputProps, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, radius, spacing } from "@/lib/theme";

export function Screen({ children, refreshing, onRefresh, scroll = true }: {
  children: ReactNode; refreshing?: boolean; onRefresh?: () => void; scroll?: boolean;
}) {
  if (!scroll) return <View style={styles.screen}>{children}</View>;
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.text} /> : undefined}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function SafeScreen({ children }: { children: ReactNode }) {
  return <SafeAreaView style={styles.screen}>{children}</SafeAreaView>;
}

export function Card({ title, children, right, style }: { title?: string; children: ReactNode; right?: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[styles.card, style]}>
      {(title || right) && (
        <View style={styles.cardHeader}>
          {title && <Text style={styles.cardTitle}>{title}</Text>}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

const TONES = { blue: colors.blue, emerald: colors.emerald, amber: colors.amber, rose: colors.rose, violet: colors.violet, gray: colors.textMuted };
export type Tone = keyof typeof TONES;

export function Stat({ label, value, hint, tone = "blue" }: { label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <View style={[styles.stat, { borderLeftColor: TONES[tone] }]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {hint ? <Text style={styles.muted}>{hint}</Text> : null}
    </View>
  );
}

export function Badge({ label, tone = "gray" }: { label: string; tone?: Tone }) {
  return (
    <View style={[styles.badge, { backgroundColor: `${TONES[tone]}26` }]}>
      <Text style={[styles.badgeText, { color: TONES[tone] }]}>{label}</Text>
    </View>
  );
}

export function Row({ title, subtitle, right, rightSub, onPress, rightTone }: {
  title: string; subtitle?: string; right?: string; rightSub?: string; onPress?: () => void; rightTone?: Tone;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      accessibilityRole={onPress ? "button" : undefined}>
      <View style={{ flex: 1, paddingRight: spacing.sm }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.muted} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        {right ? <Text style={[styles.mono, rightTone ? { color: TONES[rightTone] } : null]}>{right}</Text> : null}
        {rightSub ? <Text style={styles.muted}>{rightSub}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={{ marginLeft: 6 }} /> : null}
    </Pressable>
  );
}

export function Button({ label, onPress, variant = "primary", disabled, loading, icon }: {
  label: string; onPress: () => void; variant?: "primary" | "ghost" | "danger" | "success"; disabled?: boolean; loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const bg = { primary: colors.blue, ghost: "transparent", danger: colors.rose, success: colors.emerald }[variant];
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        variant === "ghost" && { borderWidth: 1, borderColor: colors.border }]}>
      {loading ? <ActivityIndicator color="#fff" /> : (
        <>
          {icon ? <Ionicons name={icon} size={16} color={colors.text} /> : null}
          <Text style={styles.buttonText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.textMuted} style={[styles.input, error ? { borderColor: colors.rose } : null]} {...props} />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.muted}>{hint}</Text> : null}
    </View>
  );
}

export interface Option { value: string; label: string; detail?: string }

/** Searchable picker shown in a modal sheet. */
export function Select({ label, value, options, onChange, placeholder = "Select…" }: {
  label: string; value: string; options: Option[]; onChange: (value: string) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = options.find((o) => o.value === value);
  const filtered = options.filter((o) => `${o.label} ${o.detail ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={[styles.input, { flexDirection: "row", alignItems: "center" }]} onPress={() => setOpen(true)} accessibilityRole="button"
        accessibilityLabel={label} accessibilityHint={selected?.label ?? placeholder}>
        <Text style={{ flex: 1, color: selected ? colors.text : colors.textMuted }} numberOfLines={1}>{selected?.label ?? placeholder}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <View style={styles.sheetHeader}>
            <Text style={styles.cardTitle}>{label}</Text>
            <Pressable onPress={() => setOpen(false)} accessibilityLabel="Close"><Ionicons name="close" size={24} color={colors.text} /></Pressable>
          </View>
          <TextInput accessibilityLabel={`Search ${label.toLowerCase()}`} style={[styles.input, { margin: spacing.lg }]} placeholder="Search" placeholderTextColor={colors.textMuted}
            value={search} onChangeText={setSearch} autoFocus />
          <FlatList data={filtered} keyExtractor={(o) => o.value} keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Empty text="Nothing matches." />}
            renderItem={({ item }) => (
              <Pressable style={styles.option} onPress={() => { onChange(item.value); setOpen(false); setSearch(""); }}>
                <Text style={[styles.rowTitle, item.value === value && { color: colors.blue }]}>{item.label}</Text>
                {item.detail ? <Text style={styles.muted}>{item.detail}</Text> : null}
              </Pressable>
            )} />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={styles.toggle} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: value }}>
      <Ionicons name={value ? "checkbox" : "square-outline"} size={22} color={value ? colors.blue : colors.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{label}</Text>
        {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Loading() {
  return <View style={{ padding: spacing.xl }}><ActivityIndicator color={colors.text} /></View>;
}

export function Empty({ text }: { text: string }) {
  return <Text style={[styles.muted, { textAlign: "center", padding: spacing.xl }]}>{text}</Text>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.errorBox}>
      <Text style={{ color: colors.amber, flex: 1 }}>{message}</Text>
      {onRetry ? <Pressable onPress={onRetry}><Text style={{ color: colors.blue, fontWeight: "600" }}>Retry</Text></Pressable> : null}
    </View>
  );
}

export function Notice({ text, tone = "blue" }: { text: string; tone?: Tone }) {
  return <View style={[styles.errorBox, { borderColor: TONES[tone] }]}><Text style={{ color: TONES[tone], flex: 1 }}>{text}</Text></View>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: 48, gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  stat: { flex: 1, minWidth: 150, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderLeftWidth: 3,
    borderWidth: 1, borderColor: colors.border },
  statLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  statValue: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4, fontVariant: ["tabular-nums"] },
  muted: { color: colors.textMuted, fontSize: 12 },
  mono: { color: colors.text, fontVariant: ["tabular-nums"], fontWeight: "600" },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: "flex-start" },
  badgeText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: "500" },
  button: { flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: radius.md, paddingVertical: 12,
    paddingHorizontal: spacing.lg, minHeight: 46 },
  buttonText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginBottom: 6, textTransform: "uppercase" },
  input: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, color: colors.text,
    paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15 },
  error: { color: colors.rose, fontSize: 12, marginTop: 4 },
  errorBox: { flexDirection: "row", gap: spacing.sm, alignItems: "center", borderWidth: 1, borderColor: colors.amber, borderRadius: radius.md,
    padding: spacing.md },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  option: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  toggle: { flexDirection: "row", gap: spacing.md, alignItems: "center", marginBottom: spacing.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
});
