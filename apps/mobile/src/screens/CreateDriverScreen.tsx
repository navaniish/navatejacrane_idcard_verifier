import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { DriverDetail } from "@navateja/api-contract";
import { BLOOD_GROUPS, DEFAULT_WORK_LOCATION } from "@navateja/validation";
import { BRAND_COLORS } from "@navateja/ui";
import { createDriver, uploadDriverPhoto } from "../api/client";

export function CreateDriverScreen({
  onCreated,
  onCancel,
}: {
  onCreated: (driver: DriverDetail) => void;
  onCancel: () => void;
}) {
  const oneYearLater = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [fullName, setFullName] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [driverNumber, setDriverNumber] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [mobileNumber, setMobileNumber] = useState("");
  const [validUntil, setValidUntil] = useState(oneYearLater);
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [workLocation, setWorkLocation] = useState(DEFAULT_WORK_LOCATION);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pickPhoto(fromCamera: boolean) {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission required", "Camera or gallery access is required to add a driver photo.");
      return;
    }
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: true, aspect: [4, 5] })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.85, allowsEditing: true, aspect: [4, 5] });

    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  async function handleSubmit() {
    setError(null);
    setBusy(true);
    try {
      const driver = await createDriver({
        fullName,
        employeeNumber,
        ...(driverNumber.trim() ? { driverNumber: driverNumber.trim() } : {}),
        bloodGroup,
        mobileNumber,
        validUntil: new Date(`${validUntil}T23:59:59.000Z`).toISOString(),
        emergencyContactName,
        emergencyContactPhone,
        workLocation,
      });

      if (photoUri) {
        await uploadDriverPhoto(driver.id, photoUri);
      }
      onCreated(driver);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create driver.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Create EV Car Driver</Text>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <Text style={styles.label}>Full Name *</Text>
      <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />

      <Text style={styles.label}>Employee / ID Number *</Text>
      <TextInput style={styles.input} value={employeeNumber} onChangeText={setEmployeeNumber} />

      <Text style={styles.label}>Driver Number (leave blank for auto 01, 02...)</Text>
      <TextInput style={styles.input} value={driverNumber} onChangeText={setDriverNumber} />

      <Text style={styles.label}>Blood Group *</Text>
      <View style={styles.chipWrap}>
        {BLOOD_GROUPS.map((bg) => (
          <TouchableOpacity
            key={bg}
            style={[styles.chip, bloodGroup === bg && styles.chipActive]}
            onPress={() => setBloodGroup(bg)}
          >
            <Text style={styles.chipText}>{bg}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Mobile Number *</Text>
      <TextInput style={styles.input} keyboardType="phone-pad" value={mobileNumber} onChangeText={setMobileNumber} />

      <Text style={styles.label}>Validity Date (YYYY-MM-DD) *</Text>
      <TextInput style={styles.input} value={validUntil} onChangeText={setValidUntil} />

      <Text style={styles.label}>Emergency Contact Name *</Text>
      <TextInput style={styles.input} value={emergencyContactName} onChangeText={setEmergencyContactName} />

      <Text style={styles.label}>Emergency Contact Phone *</Text>
      <TextInput
        style={styles.input}
        keyboardType="phone-pad"
        value={emergencyContactPhone}
        onChangeText={setEmergencyContactPhone}
      />

      <Text style={styles.label}>Work Location</Text>
      <TextInput style={styles.input} value={workLocation} onChangeText={setWorkLocation} />

      <View style={styles.row}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => pickPhoto(true)}>
          <Text style={styles.secondaryBtnText}>Capture Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => pickPhoto(false)}>
          <Text style={styles.secondaryBtnText}>Choose Gallery</Text>
        </TouchableOpacity>
      </View>
      {photoUri && <Text style={styles.photoNote}>Photo attached ready for upload.</Text>}

      <View style={styles.row}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={onCancel}>
          <Text style={styles.secondaryBtnText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryBtn} disabled={busy} onPress={handleSubmit}>
          <Text style={styles.primaryBtnText}>{busy ? "Saving..." : "Create Driver"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: BRAND_COLORS.white, padding: 16, paddingBottom: 32 },
  title: { fontSize: 20, fontWeight: "800", color: BRAND_COLORS.industrialCharcoal, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "700", color: BRAND_COLORS.industrialCharcoal, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#6B7280",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: BRAND_COLORS.white,
    color: BRAND_COLORS.industrialCharcoal,
    marginBottom: 11,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  chip: {
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    backgroundColor: BRAND_COLORS.surfaceSubtle,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipActive: { backgroundColor: BRAND_COLORS.safetyYellowSoft, borderColor: BRAND_COLORS.safetyYellow },
  chipText: { fontWeight: "700", color: BRAND_COLORS.industrialCharcoal },
  row: { flexDirection: "row", gap: 10, marginTop: 10 },
  primaryBtn: {
    flex: 1,
    backgroundColor: BRAND_COLORS.safetyYellow,
    borderColor: "#EAB308",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { fontWeight: "800", color: BRAND_COLORS.industrialCharcoal },
  secondaryBtn: {
    flex: 1,
    backgroundColor: BRAND_COLORS.white,
    borderColor: BRAND_COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtnText: { fontWeight: "700", color: BRAND_COLORS.industrialCharcoal },
  photoNote: { fontSize: 12.5, color: "#065F46", fontWeight: "700", marginTop: 6 },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#EF4444",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { color: "#991B1B", fontWeight: "600" },
});
