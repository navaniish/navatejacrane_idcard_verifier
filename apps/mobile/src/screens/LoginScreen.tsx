import React, { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import type { AuthUser } from "@navateja/api-contract";
import { BRAND_COLORS } from "@navateja/ui";
import { getApiBaseUrl, loginAdmin, setApiBaseUrl } from "../api/client";

export function LoginScreen({ onLoggedIn }: { onLoggedIn: (user: AuthUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [serverUrl, setServerUrl] = useState("https://navatejacrane-idcard-verifier-4ysm.vercel.app");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    getApiBaseUrl().then(setServerUrl).catch(() => {});
  }, []);

  async function handleLogin() {
    setError(null);
    setBusy(true);
    try {
      await setApiBaseUrl(serverUrl);
      const user = await loginAdmin(email.trim(), password);
      onLoggedIn(user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.accentBar} />
      <View style={styles.card}>
        <Image
          source={require("../../assets/brand/navateja-master-cutout@3x.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>EV CAR DRIVER ID • ANDROID</Text>
        </View>

        <Text style={styles.heading}>Authorised Admin Login</Text>
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <Text style={styles.label}>Work Email</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          placeholder="Enter work email"
          placeholderTextColor="#9CA3AF"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder="Enter password"
          placeholderTextColor="#9CA3AF"
        />

        <TouchableOpacity onPress={() => setShowAdvanced((v) => !v)} style={styles.linkBtn}>
          <Text style={styles.linkText}>
            {showAdvanced ? "Hide Server URL" : "Configure Server URL"}
          </Text>
        </TouchableOpacity>

        {showAdvanced && (
          <>
            <Text style={styles.label}>Backend API Base URL</Text>
            <TextInput
              style={styles.input}
              autoCapitalize="none"
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder="https://verify.example.com"
              placeholderTextColor="#9CA3AF"
            />
          </>
        )}

        <TouchableOpacity
          style={[styles.primaryBtn, busy && { opacity: 0.65 }]}
          disabled={busy}
          onPress={handleLogin}
        >
          <Text style={styles.primaryBtnText}>{busy ? "Signing In..." : "Sign In"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: BRAND_COLORS.white,
    justifyContent: "center",
    padding: 20,
  },
  accentBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: BRAND_COLORS.safetyYellow,
  },
  card: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 14,
    padding: 22,
  },
  logo: {
    width: 170,
    height: 110,
    alignSelf: "center",
    marginBottom: 10,
  },
  badge: {
    alignSelf: "center",
    backgroundColor: BRAND_COLORS.safetyYellowSoft,
    borderColor: BRAND_COLORS.safetyYellow,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 12,
    marginBottom: 18,
  },
  badgeText: {
    color: BRAND_COLORS.industrialCharcoal,
    fontSize: 11,
    fontWeight: "700",
  },
  heading: {
    fontSize: 20,
    fontWeight: "800",
    color: BRAND_COLORS.industrialCharcoal,
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND_COLORS.industrialCharcoal,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: "#6B7280",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: BRAND_COLORS.industrialCharcoal,
    backgroundColor: BRAND_COLORS.white,
    marginBottom: 12,
  },
  primaryBtn: {
    backgroundColor: BRAND_COLORS.safetyYellow,
    borderColor: "#EAB308",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 6,
  },
  primaryBtnText: {
    color: BRAND_COLORS.industrialCharcoal,
    fontSize: 16,
    fontWeight: "800",
  },
  linkBtn: {
    marginBottom: 10,
  },
  linkText: {
    color: BRAND_COLORS.steelBlue,
    fontSize: 13,
    fontWeight: "600",
  },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderColor: "#EF4444",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    color: "#991B1B",
    fontWeight: "600",
  },
});
