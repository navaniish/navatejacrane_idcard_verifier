import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import type { AuthUser, DriverSummary } from "@navateja/api-contract";
import { BRAND_COLORS, STATUS_TOKENS } from "@navateja/ui";
import { listDrivers } from "../api/client";
import { DriverListSkeleton } from "../components/SkeletonLoader";

export function DriversScreen({
  user,
  onSelectDriver,
  onOpenCreate,
  onOpenScanner,
}: {
  user: AuthUser;
  onSelectDriver: (driverId: string) => void;
  onOpenCreate: () => void;
  onOpenScanner: () => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [items, setItems] = useState<DriverSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canCreate = user.role === "ADMIN" || user.role === "OPERATOR";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDrivers(search, status);
      setItems(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load drivers.");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.container}>
      <View style={styles.topActions}>
        <TouchableOpacity style={styles.steelBtn} onPress={onOpenScanner}>
          <Text style={styles.steelBtnText}>Scan QR Code</Text>
        </TouchableOpacity>
        {canCreate && (
          <TouchableOpacity style={styles.primaryBtn} onPress={onOpenCreate}>
            <Text style={styles.primaryBtnText}>+ New Driver</Text>
          </TouchableOpacity>
        )}
      </View>

      <TextInput
        style={styles.searchInput}
        placeholder="Search name, employee ID, driver no..."
        placeholderTextColor="#9CA3AF"
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={load}
        returnKeyType="search"
      />

      <View style={styles.filterRow}>
        {["ALL", "ACTIVE", "EXPIRED", "REVOKED"].map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.chip, status === s && styles.chipActive]}
            onPress={() => setStatus(s)}
          >
            <Text style={[styles.chipText, status === s && styles.chipTextActive]}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {loading ? (
        <DriverListSkeleton count={6} />
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No Matching Drivers</Text>
          <Text style={styles.emptySub}>Adjust search keywords or status filters.</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={load}
              colors={[BRAND_COLORS.steelBlue]}
            />
          }
          contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const st = STATUS_TOKENS[item.effectiveStatus];
            return (
              <TouchableOpacity style={styles.rowCard} onPress={() => onSelectDriver(item.id)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.fullName}</Text>
                  <Text style={styles.meta}>
                    Driver #{item.driverNumber} • Emp {item.employeeNumber} • {item.bloodGroup}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: st.bg, borderColor: st.border },
                  ]}
                >
                  <Text style={[styles.statusText, { color: st.text }]}>{st.badgeText}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND_COLORS.white,
    padding: 16,
  },
  topActions: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: BRAND_COLORS.safetyYellow,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EAB308",
  },
  primaryBtnText: {
    color: BRAND_COLORS.industrialCharcoal,
    fontWeight: "800",
    fontSize: 14,
  },
  steelBtn: {
    flex: 1,
    backgroundColor: BRAND_COLORS.steelBlue,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: "center",
  },
  steelBtnText: {
    color: BRAND_COLORS.white,
    fontWeight: "800",
    fontSize: 14,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: "#6B7280",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: BRAND_COLORS.white,
    color: BRAND_COLORS.industrialCharcoal,
    marginBottom: 10,
  },
  filterRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 12,
  },
  chip: {
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    backgroundColor: BRAND_COLORS.surfaceSubtle,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  chipActive: {
    backgroundColor: BRAND_COLORS.safetyYellowSoft,
    borderColor: BRAND_COLORS.safetyYellow,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND_COLORS.charcoalMuted,
  },
  chipTextActive: {
    color: BRAND_COLORS.industrialCharcoal,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 10,
    padding: 13,
  },
  name: {
    fontSize: 15,
    fontWeight: "800",
    color: BRAND_COLORS.industrialCharcoal,
  },
  meta: {
    fontSize: 12.5,
    color: BRAND_COLORS.charcoalMuted,
    marginTop: 2,
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "800",
  },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#EF4444",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  errorText: { color: "#991B1B", fontWeight: "600" },
  emptyBox: {
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 10,
    padding: 24,
    alignItems: "center",
    marginTop: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: BRAND_COLORS.industrialCharcoal },
  emptySub: { fontSize: 13, color: BRAND_COLORS.charcoalMuted, marginTop: 4 },
});
