import { z } from "zod";

export const USER_ROLES = ["ADMIN", "OPERATOR", "VIEWER"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const DRIVER_STATUSES = ["ACTIVE", "EXPIRED", "DEACTIVATED", "REVOKED"] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const VERIFICATION_RESULTS = [
  "VALID",
  "EXPIRED",
  "REVOKED",
  "INVALID",
  "RATE_LIMITED",
] as const;
export type VerificationResult = (typeof VERIFICATION_RESULTS)[number];

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

export const DEFAULT_COMPANY_NAME = "NAVATEJA CRANES";
export const DEFAULT_COMPANY_TAGLINE = "LIFTING STRENGTH. BUILDING TRUST.";
export const DEFAULT_DRIVER_CATEGORY = "EV CAR DRIVER";
export const DEFAULT_WORK_LOCATION = "SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)";

export const CR80_PORTRAIT_MM = {
  width: 53.98,
  height: 85.6,
  bleed: 2.0,
} as const;

export const CARD_TERMS_AND_CONDITIONS = [
  "This ID card is the property of the issuing vendor/company.",
  "The card must be displayed at all times while on duty.",
  "This ID card is valid only for authorized work at the site.",
] as const;

export function computeEffectiveDriverStatus(
  storedStatus: DriverStatus,
  validUntil: Date | string,
  now: Date = new Date()
): DriverStatus {
  if (storedStatus === "REVOKED") return "REVOKED";
  if (storedStatus === "DEACTIVATED") return "DEACTIVATED";
  const expiry = validUntil instanceof Date ? validUntil : new Date(validUntil);
  if (Number.isNaN(expiry.getTime()) || expiry.getTime() < now.getTime()) {
    return "EXPIRED";
  }
  return "ACTIVE";
}

export function mapStatusToPublicVerification(
  effectiveStatus: DriverStatus
): {
  state: "Valid" | "Expired" | "Revoked / Inactive";
  result: "VALID" | "EXPIRED" | "REVOKED";
} {
  switch (effectiveStatus) {
    case "ACTIVE":
      return { state: "Valid", result: "VALID" };
    case "EXPIRED":
      return { state: "Expired", result: "EXPIRED" };
    case "DEACTIVATED":
    case "REVOKED":
      return { state: "Revoked / Inactive", result: "REVOKED" };
  }
}

export function formatDriverNumber(
  sequence: number,
  prefix: string = "",
  padding: number = 2
): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  const safePad = Math.min(6, Math.max(1, Math.floor(padding)));
  return `${prefix}${String(safeSeq).padStart(safePad, "0")}`;
}

export const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(180),
  password: z.string().min(1, "Password is required.").max(200),
  clientType: z.enum(["WEB", "ANDROID"]).optional().default("WEB"),
});

export const createDriverSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  employeeNumber: z
    .string()
    .trim()
    .min(2, "Employee/ID number is required.")
    .max(50)
    .regex(/^[A-Za-z0-9\-_/]+$/, "Employee/ID number may contain letters, numbers, -, _, and /."),
  driverNumber: z
    .string()
    .trim()
    .min(1, "Driver number cannot be empty.")
    .max(30)
    .regex(/^[A-Za-z0-9\-_/]+$/, "Driver number may contain letters, numbers, -, _, and /.")
    .optional(),
  category: z.string().trim().min(2).max(60).optional().default(DEFAULT_DRIVER_CATEGORY),
  workLocation: z.string().trim().min(3).max(160).optional().default(DEFAULT_WORK_LOCATION),
  bloodGroup: z.enum(BLOOD_GROUPS, {
    errorMap: () => ({ message: "Select a valid blood group." }),
  }),
  mobileNumber: z
    .string()
    .trim()
    .regex(phoneRegex, "Enter a valid mobile number (7-20 digits)."),
  validUntil: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Enter a valid expiry date."),
  emergencyContactName: z
    .string()
    .trim()
    .min(2, "Emergency contact name is required.")
    .max(120),
  emergencyContactPhone: z
    .string()
    .trim()
    .regex(phoneRegex, "Enter a valid emergency contact phone number."),
  notes: z.string().trim().max(1000).optional().nullable(),
  issuedAt: z
    .string()
    .trim()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Enter a valid issue date.")
    .optional()
    .nullable(),
});

export const updateDriverSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  employeeNumber: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Za-z0-9\-_/]+$/)
    .optional(),
  driverNumber: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .regex(/^[A-Za-z0-9\-_/]+$/)
    .optional(),
  category: z.string().trim().min(2).max(60).optional(),
  workLocation: z.string().trim().min(3).max(160).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  mobileNumber: z.string().trim().regex(phoneRegex).optional(),
  validUntil: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Enter a valid expiry date.")
    .optional(),
  emergencyContactName: z.string().trim().min(2).max(120).optional(),
  emergencyContactPhone: z.string().trim().regex(phoneRegex).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  issuedAt: z
    .string()
    .trim()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)))
    .optional()
    .nullable(),
  status: z.enum(["ACTIVE"]).optional(),
});

export const driverActionReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Provide a brief reason (at least 3 characters).")
    .max(300),
});

export const driverListQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z.enum(["ALL", ...DRIVER_STATUSES]).optional().default("ALL"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const auditLogQuerySchema = z.object({
  actor: z.string().trim().max(120).optional().default(""),
  action: z.string().trim().max(80).optional().default(""),
  target: z.string().trim().max(120).optional().default(""),
  outcome: z.string().trim().max(40).optional().default(""),
  from: z.string().trim().optional().default(""),
  to: z.string().trim().optional().default(""),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const createAdminUserSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(180),
  fullName: z.string().trim().min(2).max(120),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .max(200),
  role: z.enum(USER_ROLES).optional().default("ADMIN"),
});

export const updateAdminUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(USER_ROLES).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(10).max(200).optional(),
});

export const updateSettingsSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  companyTagline: z.string().trim().min(2).max(160),
  workLocation: z.string().trim().min(3).max(160),
  driverNumberPrefix: z.string().trim().max(16).regex(/^[A-Za-z0-9\-_]*$/),
  driverNumberPadding: z.coerce.number().int().min(1).max(6),
  nextDriverSequence: z.coerce.number().int().min(1).max(999999),
  cardTemplateVersion: z.string().trim().min(2).max(40),
  showPhotoOnPublicVerify: z.boolean(),
  showEmergencyOnCard: z.boolean(),
  showAuthorizedSignatureBox: z.boolean(),
  auditRetentionDays: z.coerce.number().int().min(30).max(3650),
  verificationEventRetentionDays: z.coerce.number().int().min(30).max(3650),
  revokedTokenRetentionDays: z.coerce.number().int().min(30).max(3650),
});
