import React, { useEffect, useState } from "react";
import {
  Alert,
  BackHandler,
  Image,
  Linking,
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { AuthUser } from "@navateja/api-contract";
import { BRAND_COLORS } from "@navateja/ui";
import { checkForAppUpdate, fetchCurrentUser, logoutAdmin } from "./src/api/client";
import { SkeletonBlock } from "./src/components/SkeletonLoader";
import { CreateDriverScreen } from "./src/screens/CreateDriverScreen";
import { DriverDetailScreen } from "./src/screens/DriverDetailScreen";
import { DriversScreen } from "./src/screens/DriversScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { ScannerScreen } from "./src/screens/ScannerScreen";

const ANDROID_STATUS_BAR_HEIGHT =
  Platform.OS === "android" ? (RNStatusBar.currentHeight ?? 28) : 0;

type Route =
  | { name: "drivers" }
  | { name: "create" }
  | { name: "detail"; driverId: string }
  | { name: "scanner" };

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [route, setRoute] = useState<Route>({ name: "drivers" });

  useEffect(() => {
    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));

    checkForAppUpdate().then((update) => {
      if (!update) return;
      const buttons = update.forceUpdate
        ? [
            {
              text: "Update Now",
              onPress: () => Linking.openURL(update.apkUrl),
            },
          ]
        : [
            { text: "Later", style: "cancel" as const },
            {
              text: "Update Now",
              onPress: () => Linking.openURL(update.apkUrl),
            },
          ];
      Alert.alert(
        `Update Available (v${update.latestVersion})`,
        update.releaseNotes || "A newer version of NAVATEJA CRANES Driver ID is available.",
        buttons,
        { cancelable: !update.forceUpdate }
      );
    });
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (user && route.name !== "drivers") {
        setRoute({ name: "drivers" });
        return true;
      }

      Alert.alert(
        "Close App",
        "Exit NAVATEJA CRANES Driver ID?",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Close", style: "destructive", onPress: () => BackHandler.exitApp() },
        ],
        { cancelable: true }
      );
      return true;
    });

    return () => sub.remove();
  }, [user, route.name]);

  async function handleLogout() {
    await logoutAdmin();
    setUser(null);
    setRoute({ name: "drivers" });
  }

  if (checkingSession) {
    return (
      <SafeAreaView style={styles.splash}>
        <StatusBar style="dark" />
        <Image
          source={require("./assets/brand/navateja-master-cutout.png")}
          style={{ width: 170, height: 110, marginBottom: 18 }}
          resizeMode="contain"
        />
        <SkeletonBlock width={180} height={10} borderRadius={999} style={{ marginBottom: 8 }} />
        <SkeletonBlock width={120} height={10} borderRadius={999} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar style="dark" />
        <LoginScreen onLoggedIn={(u) => setUser(u)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.accentBar} />
      <View style={styles.header}>
        <Image
          source={require("./assets/brand/navateja-horizontal-cutout.png")}
          style={styles.headerLogo}
          resizeMode="contain"
        />
        <View style={styles.headerActions}>
          <Text style={styles.roleBadge}>{user.role}</Text>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </View>

      {route.name === "drivers" && (
        <DriversScreen
          user={user}
          onSelectDriver={(driverId) => setRoute({ name: "detail", driverId })}
          onOpenCreate={() => setRoute({ name: "create" })}
          onOpenScanner={() => setRoute({ name: "scanner" })}
        />
      )}

      {route.name === "create" && (
        <CreateDriverScreen
          onCreated={(driver) => setRoute({ name: "detail", driverId: driver.id })}
          onCancel={() => setRoute({ name: "drivers" })}
        />
      )}

      {route.name === "detail" && (
        <DriverDetailScreen
          driverId={route.driverId}
          user={user}
          onBack={() => setRoute({ name: "drivers" })}
        />
      )}

      {route.name === "scanner" && (
        <ScannerScreen onClose={() => setRoute({ name: "drivers" })} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BRAND_COLORS.white,
    paddingTop: ANDROID_STATUS_BAR_HEIGHT,
  },
  splash: {
    flex: 1,
    backgroundColor: BRAND_COLORS.white,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: ANDROID_STATUS_BAR_HEIGHT,
  },
  accentBar: { height: 3, backgroundColor: BRAND_COLORS.safetyYellow },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    minHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: BRAND_COLORS.lightGray,
    backgroundColor: BRAND_COLORS.white,
  },
  headerLogo: { width: 126, height: 30, flexShrink: 1 },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  roleBadge: {
    fontSize: 11,
    fontWeight: "800",
    color: BRAND_COLORS.steelBlue,
    backgroundColor: BRAND_COLORS.steelBlueSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  logoutBtn: {
    borderWidth: 1,
    borderColor: BRAND_COLORS.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND_COLORS.industrialCharcoal,
  },
});
