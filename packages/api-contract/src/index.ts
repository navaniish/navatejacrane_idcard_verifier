import type { DriverStatus, UserRole, VerificationResult } from "@navateja/validation";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface LoginResponse {
  user: AuthUser;
  accessToken?: string;
  refreshToken?: string;
  expiresAt: string;
}

export interface DriverSummary {
  id: string;
  fullName: string;
  employeeNumber: string;
  driverNumber: string;
  category: string;
  workLocation: string;
  bloodGroup: string;
  validUntil: string;
  storedStatus: DriverStatus;
  effectiveStatus: DriverStatus;
  hasPhoto: boolean;
  hasActiveToken: boolean;
  tokenPrefix: string | null;
  issuedAt: string | null;
  updatedAt: string;
}

export interface DriverDetail extends DriverSummary {
  mobileNumber: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  notes: string | null;
  deactivatedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  activeTokenIssuedAt: string | null;
  photoUrl: string | null;
  verificationUrl: string | null;
}

export interface DriverListResponse {
  items: DriverSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PublicVerificationResponse {
  found: boolean;
  state: "Valid" | "Expired" | "Revoked / Inactive" | "Invalid";
  result: VerificationResult;
  companyName: string;
  companyTagline: string;
  driver: {
    fullName: string;
    category: string;
    driverNumber: string;
    validUntil: string;
    photoDataUrl: string | null;
    employeeNumber?: string;
    bloodGroup?: string;
    workLocation?: string;
    issuedAt?: string | null;
  } | null;
  checkedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  requestId: string;
  ipHash: string | null;
  userAgentSummary: string | null;
  createdAt: string;
}

export interface SystemSettingsDto {
  id: string;
  companyName: string;
  companyTagline: string;
  workLocation: string;
  driverNumberPrefix: string;
  driverNumberPadding: number;
  nextDriverSequence: number;
  cardTemplateVersion: string;
  showPhotoOnPublicVerify: boolean;
  showEmergencyOnCard: boolean;
  showAuthorizedSignatureBox: boolean;
  auditRetentionDays: number;
  verificationEventRetentionDays: number;
  revokedTokenRetentionDays: number;
  updatedAt: string;
}

export interface DashboardSummary {
  counts: {
    total: number;
    active: number;
    expired: number;
    deactivated: number;
    revoked: number;
  };
  recentChanges: AuditLogEntry[];
  recentVerifications: {
    id: string;
    result: VerificationResult;
    userAgentSummary: string | null;
    createdAt: string;
  }[];
}
