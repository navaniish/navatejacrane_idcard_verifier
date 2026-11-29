import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import type { PublicVerificationResponse } from "@navateja/api-contract";
import { BRAND_COLORS, STATUS_TOKENS } from "@navateja/ui";
import { verifyScannedToken } from "../api/client";
import { SkeletonBlock } from "../components/SkeletonLoader";

function formatDate(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "NC"
  );
}

export function ScannerScreen({ onClose }: { onClose: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<PublicVerificationResponse | null>(null);
  const [scanningPaused, setScanningPaused] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const scanLineAnim = useRef(new Animated.Value(0)).current;
  const [boxSize, setBoxSize] = useState(260);

  useEffect(() => {
    if (result || verifying) return;
    scanLineAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [result, verifying, scanLineAnim]);

  async function handleScan({ data }: { data: string }) {
    if (scanningPaused || verifying) return;
    setScanningPaused(true);
    setVerifying(true);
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
    } finally {
      setVerifying(false);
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

  const scanLineTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, Math.max(40, boxSize - 16)],
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Scan Driver QR Code</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={{ color: BRAND_COLORS.steelBlue, fontWeight: "700" }}>Close</Text>
        </TouchableOpacity>
      </View>

      {verifying ? (
        <View style={styles.resultCard}>
          <SkeletonBlock width="100%" height={48} borderRadius={10} style={{ marginBottom: 16 }} />
          <View style={{ alignItems: "center", marginBottom: 16 }}>
            <SkeletonBlock width={112} height={112} borderRadius={56} />
            <SkeletonBlock width="60%" height={20} borderRadius={6} style={{ marginTop: 12 }} />
            <SkeletonBlock width="38%" height={16} borderRadius={999} style={{ marginTop: 8 }} />
          </View>
          <SkeletonBlock width="100%" height={150} borderRadius={10} />
        </View>
      ) : !result ? (
        <View style={styles.scannerCenter}>
          <View
            style={styles.squareCameraWrap}
            onLayout={(e) => setBoxSize(e.nativeEvent.layout.width)}
          >
            <CameraView
              style={StyleSheet.absoluteFillObject}
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={handleScan}
            />

            {/* Animated Laser Scan Line */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.scanLine,
                { transform: [{ translateY: scanLineTranslateY }] },
              ]}
            />

            {/* 4 Corner Brackets */}
            <View pointerEvents="none" style={[styles.corner, styles.cornerTL]} />
            <View pointerEvents="none" style={[styles.corner, styles.cornerTR]} />
            <View pointerEvents="none" style={[styles.corner, styles.cornerBL]} />
            <View pointerEvents="none" style={[styles.corner, styles.cornerBR]} />
          </View>
          <Text style={styles.scanHint}>Align the ID card QR code inside the square frame</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <View style={styles.resultCard}>
            {st && (
              <View style={[styles.statusBanner, { backgroundColor: st.bg, borderColor: st.border }]}>
                <Text style={[styles.statusTitle, { color: st.text }]}>{result.state}</Text>
              </View>
            )}

            {result.found && result.driver ? (
              <View style={{ marginTop: 16 }}>
                {/* Driver Photo + Name + Category */}
                <View style={styles.profileHeader}>
                  <View style={styles.photoRing}>
                    {result.driver.photoDataUrl ? (
                      <Image
                        source={{ uri: result.driver.photoDataUrl }}
                        style={styles.photoImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.photoFallback}>
                        <Text style={styles.photoInitials}>{getInitials(result.driver.fullName)}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.driverName}>{result.driver.fullName}</Text>
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryText}>{result.driver.category || "CAR DRIVER"}</Text>
                  </View>
                </View>

                {/* Total Driver Details Table */}
                <View style={styles.detailsBox}>
                  <DetailRow label="Driver No" value={result.driver.driverNumber} highlight />
                  <DetailRow
                    label="Employee ID"
                    value={result.driver.employeeNumber || result.driver.driverNumber}
                  />
                  <DetailRow
                    label="Blood Group"
                    value={result.driver.bloodGroup || "-"}
                    danger
                  />
                  <DetailRow
                    label="Work Location"
                    value={result.driver.workLocation || "NAVATEJA CRANES"}
                  />
                  <DetailRow label="Issued Date" value={formatDate(result.driver.issuedAt)} />
                  <DetailRow label="Valid Until" value={formatDate(result.driver.validUntil)} />
                  <DetailRow label="Company" value={result.companyName} last />
                </View>
              </View>
            ) : (
              <Text style={[styles.meta, { marginTop: 14, textAlign: "center" }]}>
                Verification link is invalid, expired, or revoked.
              </Text>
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
        </ScrollView>
      )}
    </View>
  );
}

function DetailRow({
  label,
  value,
  highlight,
  danger,
  last,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  danger?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.detailRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text
        style={[
          styles.detailValue,
          highlight && { color: BRAND_COLORS.steelBlue },
          danger && { color: "#DC2626" },
        ]}
      >
        {value}
      </Text>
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
  scannerCenter: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 10,
  },
  squareCameraWrap: {
    width: "100%",
    maxWidth: 320,
    aspectRatio: 1,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#0F172A",
    borderWidth: 2,
    borderColor: BRAND_COLORS.steelBlue,
    position: "relative",
  },
  scanLine: {
    position: "absolute",
    left: 14,
    right: 14,
    height: 3,
    borderRadius: 999,
    backgroundColor: BRAND_COLORS.safetyYellow,
    shadowColor: BRAND_COLORS.safetyYellow,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
    elevation: 6,
  },
  corner: {
    position: "absolute",
    width: 28,
    height: 28,
    borderColor: BRAND_COLORS.safetyYellow,
  },
  cornerTL: { top: 10, left: 10, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 8 },
  cornerTR: { top: 10, right: 10, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 8 },
  cornerBL: { bottom: 10, left: 10, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 10, right: 10, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 8 },
  scanHint: {
    marginTop: 16,
    fontSize: 13,
    fontWeight: "600",
    color: BRAND_COLORS.charcoalMuted,
    textAlign: "center",
  },
  resultCard: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 14,
    padding: 16,
  },
  statusBanner: { borderWidth: 2, borderRadius: 10, padding: 12, alignItems: "center" },
  statusTitle: { fontSize: 19, fontWeight: "800" },
  profileHeader: { alignItems: "center", marginBottom: 14 },
  photoRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    padding: 4,
    backgroundColor: BRAND_COLORS.safetyYellow,
    borderWidth: 2,
    borderColor: "#022044",
    marginBottom: 10,
  },
  photoImg: { width: "100%", height: "100%", borderRadius: 52 },
  photoFallback: {
    flex: 1,
    borderRadius: 52,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
  },
  photoInitials: { fontSize: 30, fontWeight: "800", color: "#022044" },
  driverName: { fontSize: 19, fontWeight: "800", color: BRAND_COLORS.industrialCharcoal, textAlign: "center" },
  categoryBadge: {
    marginTop: 6,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: BRAND_COLORS.safetyYellow,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  categoryText: { fontSize: 12, fontWeight: "800", color: BRAND_COLORS.steelBlue },
  detailsBox: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    gap: 10,
  },
  detailLabel: { fontSize: 13, fontWeight: "700", color: BRAND_COLORS.charcoalMuted },
  detailValue: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND_COLORS.industrialCharcoal,
    flexShrink: 1,
    textAlign: "right",
  },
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
