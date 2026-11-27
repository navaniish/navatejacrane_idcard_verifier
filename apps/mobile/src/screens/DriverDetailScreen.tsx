import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { AuthUser, DriverDetail } from "@navateja/api-contract";
import { BRAND_COLORS, STATUS_TOKENS } from "@navateja/ui";
import {
  deactivateDriver,
  downloadAndShareCardPdf,
  getDriverDetail,
  revokeDriver,
  updateDriver,
  uploadDriverPhoto,
} from "../api/client";

export function DriverDetailScreen({
  driverId,
  user,
  onBack,
}: {
  driverId: string;
  user: AuthUser;
  onBack: () => void;
}) {
  const canEdit = user.role === "ADMIN";
  const [driver, setDriver] = useState<DriverDetail | null>(null);
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await getDriverDetail(driverId);
      setDriver(detail);
      setFullName(detail.fullName);
      setMobileNumber(detail.mobileNumber);
      setValidUntil(detail.validUntil.slice(0, 10));
    } catch (e) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to load driver.");
    } finally {
      setLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSave() {
    if (!driver) return;
    setBusy(true);
    try {
      const updated = await updateDriver(driver.id, {
        fullName,
        mobileNumber,
        validUntil: new Date(`${validUntil}T23:59:59.000Z`).toISOString(),
      });
      setDriver(updated);
      Alert.alert("Saved", "Driver record updated.");
    } catch (e) {
      Alert.alert("Save Failed", e instanceof Error ? e.message : "Unable to update.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoUpload(fromCamera: boolean) {
    if (!driver) return;
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: true, aspect: [4, 5] })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.85, allowsEditing: true, aspect: [4, 5] });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    try {
      await uploadDriverPhoto(driver.id, res.assets[0].uri);
      await load();
      Alert.alert("Uploaded", "Driver photo updated securely.");
    } catch (e) {
      Alert.alert("Upload Error", e instanceof Error ? e.message : "Unable to upload.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusTransition(kind: "deactivate" | "revoke") {
    if (!driver) return;
    if (reason.trim().length < 3) {
      Alert.alert("Reason required", "Enter at least 3 characters in the Reason field first.");
      return;
    }
    setBusy(true);
    try {
      const updated =
        kind === "deactivate"
          ? await deactivateDriver(driver.id, reason.trim())
          : await revokeDriver(driver.id, reason.trim());
      setDriver(updated);
      setReason("");
      Alert.alert("Updated", `Driver status changed to ${updated.effectiveStatus}.`);
    } catch (e) {
      Alert.alert("Action Failed", e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSharePdf() {
    if (!driver) return;
    setBusy(true);
    try {
      await downloadAndShareCardPdf(driver.id, driver.driverNumber);
    } catch (e) {
      Alert.alert("PDF Error", e instanceof Error ? e.message : "Unable to export PDF.");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !driver) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={BRAND_COLORS.steelBlue} />
      </View>
    );
  }

  const st = STATUS_TOKENS[driver.effectiveStatus];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity onPress={onBack} style={{ marginBottom: 10 }}>
        <Text style={{ color: BRAND_COLORS.steelBlue, fontWeight: "700" }}>← Back to Drivers</Text>
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.name}>{driver.fullName}</Text>
        <Text style={styles.meta}>
          Driver #{driver.driverNumber} • Emp {driver.employeeNumber} • Blood {driver.bloodGroup}
        </Text>
        <View style={[styles.pill, { backgroundColor: st.bg, borderColor: st.border }]}>
          <Text style={[styles.pillText, { color: st.text }]}>{st.badgeText}</Text>
        </View>

        <TouchableOpacity style={styles.steelBtn} disabled={busy} onPress={handleSharePdf}>
          <Text style={styles.steelBtnText}>Download / Share CR80 PDF</Text>
        </TouchableOpacity>
      </View>

      {canEdit && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Edit Record &amp; Photo</Text>
          <Text style={styles.label}>Full Name</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />
          <Text style={styles.label}>Mobile Number</Text>
          <TextInput style={styles.input} value={mobileNumber} onChangeText={setMobileNumber} />
          <Text style={styles.label}>Validity Date (YYYY-MM-DD)</Text>
          <TextInput style={styles.input} value={validUntil} onChangeText={setValidUntil} />

          <TouchableOpacity style={styles.primaryBtn} disabled={busy} onPress={handleSave}>
            <Text style={styles.primaryBtnText}>Save Changes</Text>
          </TouchableOpacity>

          <View style={styles.row}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => handlePhotoUpload(true)}>
              <Text style={styles.secondaryBtnText}>Camera Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => handlePhotoUpload(false)}>
              <Text style={styles.secondaryBtnText}>Gallery Photo</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Deactivate / Revoke Reason</Text>
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder="Reason for audit trail"
          />
          <View style={styles.row}>
            <TouchableOpacity
              style={styles.secondaryBtn}
              disabled={busy}
              onPress={() => handleStatusTransition("deactivate")}
            >
              <Text style={styles.secondaryBtnText}>Deactivate</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dangerBtn}
              disabled={busy}
              onPress={() => handleStatusTransition("revoke")}
            >
              <Text style={styles.dangerBtnText}>Revoke Card</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: BRAND_COLORS.white },
  container: { backgroundColor: BRAND_COLORS.white, padding: 16, gap: 14, paddingBottom: 32 },
  card: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 12,
    padding: 16,
  },
  name: { fontSize: 19, fontWeight: "800", color: BRAND_COLORS.industrialCharcoal },
  meta: { fontSize: 13, color: BRAND_COLORS.charcoalMuted, marginTop: 4 },
  pill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 8,
    marginBottom: 12,
  },
  pillText: { fontSize: 11.5, fontWeight: "800" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: BRAND_COLORS.industrialCharcoal, marginBottom: 10 },
  label: { fontSize: 12.5, fontWeight: "700", color: BRAND_COLORS.industrialCharcoal, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#6B7280",
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 15,
    backgroundColor: BRAND_COLORS.white,
    color: BRAND_COLORS.industrialCharcoal,
    marginBottom: 10,
  },
  row: { flexDirection: "row", gap: 10, marginTop: 10 },
  primaryBtn: {
    backgroundColor: BRAND_COLORS.safetyYellow,
    borderColor: "#EAB308",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { fontWeight: "800", color: BRAND_COLORS.industrialCharcoal },
  steelBtn: {
    backgroundColor: BRAND_COLORS.steelBlue,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  steelBtnText: { fontWeight: "800", color: BRAND_COLORS.white },
  secondaryBtn: {
    flex: 1,
    backgroundColor: BRAND_COLORS.white,
    borderColor: BRAND_COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: "center",
  },
  secondaryBtnText: { fontWeight: "700", color: BRAND_COLORS.industrialCharcoal },
  dangerBtn: {
    flex: 1,
    backgroundColor: "#FEF2F2",
    borderColor: "#EF4444",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: "center",
  },
  dangerBtnText: { fontWeight: "800", color: "#991B1B" },
});
