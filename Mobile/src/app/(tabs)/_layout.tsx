import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";

import { colors } from "@/lib/theme";

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName) => function TabIcon({ color, size }: { color: ColorValue | null; size: number }) {
  return <Ionicons name={name} size={size} color={typeof color === "string" ? color : colors.textMuted} />;
};

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text,
      tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      tabBarActiveTintColor: colors.blue, tabBarInactiveTintColor: colors.textMuted,
    }}>
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: icon("speedometer-outline") }} />
      <Tabs.Screen name="production" options={{ title: "Production", tabBarIcon: icon("construct-outline") }} />
      <Tabs.Screen name="inventory" options={{ title: "Inventory", tabBarIcon: icon("cube-outline") }} />
      <Tabs.Screen name="sales" options={{ title: "Sales", tabBarIcon: icon("receipt-outline") }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("menu-outline") }} />
    </Tabs>
  );
}
