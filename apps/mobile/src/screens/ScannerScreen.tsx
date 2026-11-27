import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import type { PublicVerificationResponse } from "@navateja/api-contract";
import { BRAND_COLORS, STATUS_TOKENS } from "@navateja/ui";
import { verifyScannedToken } from "../api/client";

export function ScannerScreen({ onClose }: { onClose: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<PublicVerificationResponse | null>(null);
  const [scanningPaused, setScanningPaused] = useState(false);

  async function handleScan({ data }: { data: string }) {
    if (scanningPaused) return;
    setScanningPaused(true);
    try {
      const verification = await verifyScannedToken(data);
      setResult(verification);
    } catch {
      setResult({
        found: false,
        state: "Invalid",
        result: "INVALID",
        companyName: "NAVATEJA CRANES",
        companyTagline: "LIFTING STRENGTH. BUILDING TRUST.",
        driver: null,
        checkedAt: new Date().toISOString(),
      });
    }
  }

  if (!permission) {
    return <View style={styles.container} />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionBox}>
        <Text style={styles.title}>Camera Permission Needed</Text>
        <Text style={styles.sub}>Allow camera access to scan EV Car Driver QR verification codes.</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.primaryBtnText}>Grant Camera Access</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
          <Text style={styles.secondaryBtnText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const st = result
    ? result.state === "Valid"
      ? STATUS_TOKENS.ACTIVE
      : result.state === "Expired"
        ? STATUS_TOKENS.EXPIRED
        : result.state === "Revoked / Inactive"
          ? STATUS_TOKENS.REVOKED
          : STATUS_TOKENS.INVALID
    : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Scan Driver QR Code</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={{ color: BRAND_COLORS.steelBlue, fontWeight: "700" }}>Close</Text>
        </TouchableOpacity>
      </View>

      {!result ? (
        <View style={styles.cameraWrap}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={handleScan}
          />
        </View>
      ) : (
        <View style={styles.resultCard}>
          {st && (
            <View style={[styles.statusBanner, { backgroundColor: st.bg, borderColor: st.border }]}>
              <Text style={[styles.statusTitle, { color: st.text }]}>{result.state}</Text>
            </View>
          )}
          {result.found && result.driver ? (
            <View style={{ gap: 6, marginTop: 12 }}>
              <Text style={styles.driverName}>{result.driver.fullName}</Text>
              <Text style={styles.meta}>Category: {result.driver.category}</Text>
              <Text style={styles.meta}>Driver No: {result.driver.driverNumber}</Text>
              <Text style={styles.meta}>
                Valid Until: {new Date(result.driver.validUntil).toLocaleDateString("en-GB")}
              </Text>
            </View>
          ) : (
            <Text style={styles.meta}>Verification link invalid or revoked.</Text>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 16 }]}
            onPress={() => {
              setResult(null);
              setScanningPaused(false);
            }}
          >
            <Text style={styles.primaryBtnText}>Scan Another QR</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND_COLORS.white, padding: 16 },
  permissionBox: {
    flex: 1,
    backgroundColor: BRAND_COLORS.white,
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  title: { fontSize: 19, fontWeight: "800", color: BRAND_COLORS.industrialCharcoal },
  sub: { fontSize: 14, color: BRAND_COLORS.charcoalMuted },
  cameraWrap: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: BRAND_COLORS.safetyYellow,
  },
  resultCard: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 12,
    padding: 18,
  },
  statusBanner: { borderWidth: 2, borderRadius: 10, padding: 14, alignItems: "center" },
  statusTitle: { fontSize: 20, fontWeight: "800" },
  driverName: { fontSize: 18, fontWeight: "800", color: BRAND_COLORS.industrialCharcoal },
  meta: { fontSize: 14, color: BRAND_COLORS.charcoalMuted },
  primaryBtn: {
    backgroundColor: BRAND_COLORS.safetyYellow,
    borderWidth: 1,
    borderColor: "#EAB308",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { fontWeight: "800", color: BRAND_COLORS.industrialCharcoal },
  secondaryBtn: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.borderStrong,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtnText: { fontWeight: "700", color: BRAND_COLORS.industrialCharcoal },
});
