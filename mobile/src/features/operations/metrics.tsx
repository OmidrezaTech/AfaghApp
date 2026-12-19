import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { useColors } from "@/design-system/theme";
import { Copy, Panel, type IconName } from "@/ui/native";

export type Metric = { label: string; icon: IconName; value: string; unit?: string };

export function Metrics({ items }: { items: readonly Metric[] }) {
  const colors = useColors();
  const pairs = Array.from({ length: Math.ceil(items.length / 2) }, (_, index) => items.slice(index * 2, index * 2 + 2));
  return <View style={styles.grid}>
    {pairs.map((pair) => <View key={pair.map((item) => item.label).join("·")} style={styles.row}>
      {pair.map(({ icon, label, value, unit }) => <Panel key={label} style={styles.card}>
        <View style={styles.heading}>
          <Copy variant="small" tone="muted" style={styles.label}>{label}</Copy>
          <View style={[styles.icon, { backgroundColor: colors.alt }]}><Ionicons name={icon} size={16} color={colors.brand} /></View>
        </View>
        <Copy variant="title" style={styles.value}>{value}</Copy>
        {unit ? <Copy variant="small" tone="muted">{unit}</Copy> : null}
      </Panel>)}
      {pair.length === 1 ? <View style={styles.card} /> : null}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  grid: { gap: 12 },
  row: { direction: "rtl", flexDirection: "row", gap: 12 },
  card: { flex: 1, minHeight: 125, gap: 10 },
  heading: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { flex: 1 },
  icon: { width: 35, height: 35, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  value: { fontSize: 20, lineHeight: 30 },
});
