import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from "react-native";
import { BRAND_COLORS } from "@navateja/ui";

export function SkeletonBlock({
  width = "100%",
  height = 14,
  borderRadius = 8,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.95,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: "#E5E7EB",
          opacity,
        },
        style,
      ]}
    />
  );
}

export function DriverListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.listWrap}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.rowCard}>
          <View style={{ flex: 1, gap: 8 }}>
            <SkeletonBlock width="62%" height={16} borderRadius={6} />
            <SkeletonBlock width="84%" height={12} borderRadius={6} />
          </View>
          <SkeletonBlock width={68} height={24} borderRadius={999} />
        </View>
      ))}
    </View>
  );
}

export function DriverDetailSkeleton({ onBack }: { onBack?: () => void }) {
  return (
    <View style={styles.detailWrap}>
      {onBack && (
        <TouchableOpacity onPress={onBack} style={{ marginBottom: 10 }}>
          <Text style={{ color: BRAND_COLORS.steelBlue, fontWeight: "700" }}>
            ← Back to Drivers
          </Text>
        </TouchableOpacity>
      )}
      <View style={styles.detailCard}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <SkeletonBlock width="58%" height={22} borderRadius={6} />
          <SkeletonBlock width={72} height={26} borderRadius={999} />
        </View>
        <SkeletonBlock width="76%" height={14} borderRadius={6} style={{ marginTop: 10 }} />
        <SkeletonBlock width="45%" height={14} borderRadius={6} style={{ marginTop: 6 }} />
      </View>

      <View style={styles.detailCard}>
        <SkeletonBlock width="40%" height={16} borderRadius={6} style={{ marginBottom: 12 }} />
        <SkeletonBlock width="100%" height={42} borderRadius={10} style={{ marginBottom: 10 }} />
        <SkeletonBlock width="100%" height={42} borderRadius={10} style={{ marginBottom: 10 }} />
        <SkeletonBlock width="100%" height={42} borderRadius={10} />
      </View>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <SkeletonBlock width="48%" height={44} borderRadius={10} />
        <SkeletonBlock width="48%" height={44} borderRadius={10} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  listWrap: {
    gap: 10,
    paddingTop: 4,
  },
  rowCard: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  detailWrap: {
    padding: 14,
    gap: 12,
  },
  detailCard: {
    backgroundColor: BRAND_COLORS.white,
    borderWidth: 1,
    borderColor: BRAND_COLORS.lightGray,
    borderRadius: 12,
    padding: 14,
  },
});
