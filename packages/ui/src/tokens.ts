/**
 * Verified NavaTeja Cranes Brand Palette (Section 09 + White-Background Direction)
 * All primary text on #FFFFFF uses Industrial Charcoal (#1F2937) or Steel Blue (#0B4A6F).
 * Safety Yellow (#FFC107) is used for accents, bars, and badges paired with dark Charcoal text.
 */
export const BRAND_COLORS = {
  white: "#FFFFFF",
  surfaceSubtle: "#F9FAFB",
  surfaceMuted: "#F3F4F6",
  lightGray: "#E5E7EB",
  borderStrong: "#CBD5E1",
  industrialCharcoal: "#1F2937",
  charcoalDark: "#111827",
  charcoalMuted: "#4B5563",
  safetyYellow: "#FFC107",
  safetyYellowDeep: "#D97706",
  safetyYellowSoft: "#FFFBEB",
  steelBlue: "#0B4A6F",
  steelBlueSoft: "#EFF6FF",
} as const;

export const STATUS_TOKENS = {
  ACTIVE: {
    label: "Valid",
    badgeText: "ACTIVE",
    bg: "#ECFDF5",
    text: "#065F46",
    border: "#10B981",
  },
  EXPIRED: {
    label: "Expired",
    badgeText: "EXPIRED",
    bg: "#FFFBEB",
    text: "#92400E",
    border: "#F59E0B",
  },
  DEACTIVATED: {
    label: "Revoked / Inactive",
    badgeText: "DEACTIVATED",
    bg: "#FEF2F2",
    text: "#991B1B",
    border: "#EF4444",
  },
  REVOKED: {
    label: "Revoked / Inactive",
    badgeText: "REVOKED",
    bg: "#FEF2F2",
    text: "#991B1B",
    border: "#EF4444",
  },
  INVALID: {
    label: "Invalid",
    badgeText: "INVALID",
    bg: "#FEF2F2",
    text: "#991B1B",
    border: "#EF4444",
  },
} as const;
