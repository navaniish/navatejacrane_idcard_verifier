import * as SecureStore from "expo-secure-store";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import type {
  AuthUser,
  DriverDetail,
  DriverListResponse,
  LoginResponse,
  PublicVerificationResponse,
} from "@navateja/api-contract";

const ACCESS_TOKEN_KEY = "navateja_access_token";
const REFRESH_TOKEN_KEY = "navateja_refresh_token";
const API_BASE_KEY = "navateja_api_base_url";

const DEFAULT_API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL || "https://navatejacrane-idcard-verifier-4ysm.vercel.app";

export async function getApiBaseUrl(): Promise<string> {
  const saved = await SecureStore.getItemAsync(API_BASE_KEY);
  return (saved || DEFAULT_API_BASE).replace(/\/+$/, "");
}

export async function setApiBaseUrl(url: string): Promise<void> {
  await SecureStore.setItemAsync(API_BASE_KEY, url.replace(/\/+$/, ""));
}

async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

async function storeTokens(accessToken: string, refreshToken?: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  }
}

export async function clearSessionTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

async function tryRefreshTokens(): Promise<string | null> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;
  const base = await getApiBaseUrl();
  const res = await fetch(`${base}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    await clearSessionTokens();
    return null;
  }
  const data = (await res.json()) as LoginResponse;
  if (data.accessToken) {
    await storeTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  }
  return null;
}

async function apiFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const base = await getApiBaseUrl();
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${base}${path}`, { ...init, headers });

  if (res.status === 401 && retry) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return apiFetch<T>(path, init, false);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function loginAdmin(email: string, password: string): Promise<AuthUser> {
  const base = await getApiBaseUrl();
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, clientType: "ANDROID" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || "Invalid email or password.");
  }
  const loginRes = data as LoginResponse;
  if (loginRes.accessToken) {
    await storeTokens(loginRes.accessToken, loginRes.refreshToken);
  }
  return loginRes.user;
}

export async function logoutAdmin(): Promise<void> {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" }, false);
  } finally {
    await clearSessionTokens();
  }
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const res = await apiFetch<{ user: AuthUser }>("/api/auth/me");
  return res.user;
}

export async function listDrivers(search: string, status: string): Promise<DriverListResponse> {
  const params = new URLSearchParams({ search, status, page: "1", pageSize: "50" });
  return apiFetch<DriverListResponse>(`/api/drivers?${params.toString()}`);
}

export async function getDriverDetail(id: string): Promise<DriverDetail> {
  const res = await apiFetch<{ driver: DriverDetail }>(`/api/drivers/${id}`);
  return res.driver;
}

export async function createDriver(payload: Record<string, unknown>): Promise<DriverDetail> {
  const res = await apiFetch<{ driver: DriverDetail }>("/api/drivers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.driver;
}

export async function updateDriver(id: string, payload: Record<string, unknown>): Promise<DriverDetail> {
  const res = await apiFetch<{ driver: DriverDetail }>(`/api/drivers/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.driver;
}

export async function deactivateDriver(id: string, reason: string): Promise<DriverDetail> {
  const res = await apiFetch<{ driver: DriverDetail }>(`/api/drivers/${id}/deactivate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  return res.driver;
}

export async function revokeDriver(id: string, reason: string): Promise<DriverDetail> {
  const res = await apiFetch<{ driver: DriverDetail }>(`/api/drivers/${id}/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  return res.driver;
}

export async function uploadDriverPhoto(id: string, fileUri: string, mimeType = "image/jpeg"): Promise<void> {
  const base = await getApiBaseUrl();
  const token = await getAccessToken();
  const form = new FormData();
  form.append("file", {
    uri: fileUri,
    name: "driver-photo.jpg",
    type: mimeType,
  } as unknown as Blob);

  const res = await fetch(`${base}/api/drivers/${id}/photo`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || "Photo upload failed.");
  }
}

export async function downloadAndShareCardPdf(driverId: string, driverNumber: string): Promise<void> {
  const base = await getApiBaseUrl();
  const token = await getAccessToken();
  const targetPath = `${FileSystem.cacheDirectory}navateja-driver-${driverNumber}-cr80.pdf`;

  const result = await FileSystem.downloadAsync(
    `${base}/api/drivers/${driverId}/card.pdf?download=1`,
    targetPath,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} }
  );

  if (result.status !== 200) {
    throw new Error("Unable to download CR80 ID card PDF.");
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(result.uri, {
      mimeType: "application/pdf",
      dialogTitle: `Share NAVATEJA Driver #${driverNumber} Card PDF`,
    });
  }
}

export const APP_VERSION = "1.0.1";
export const APP_VERSION_CODE = 2;

export interface MobileUpdateInfo {
  latestVersion: string;
  versionCode: number;
  apkUrl: string;
  releaseNotes: string;
  forceUpdate: boolean;
}

export async function checkForAppUpdate(): Promise<MobileUpdateInfo | null> {
  try {
    const base = await getApiBaseUrl();
    const res = await fetch(`${base}/api/mobile/version`);
    if (!res.ok) return null;
    const data = (await res.json()) as MobileUpdateInfo;
    if (data && typeof data.versionCode === "number" && data.versionCode > APP_VERSION_CODE) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function verifyScannedToken(rawOrUrl: string): Promise<PublicVerificationResponse> {
  const base = await getApiBaseUrl();
  const trimmed = rawOrUrl.trim();
  const match = trimmed.match(/\/v\/([A-Za-z0-9_-]+)/);
  const token = match ? match[1]! : trimmed;
  const res = await fetch(`${base}/api/verify/${encodeURIComponent(token)}`);
  return (await res.json()) as PublicVerificationResponse;
}
