import Constants from "expo-constants";
import { Platform } from "react-native";
import { isProductionBuild } from "./runtime";

/** Same default as `services/api.ts` — local Docker API on :8000. */
export const LOCAL_DEV_API_ROOT = "http://localhost:8000/api/v1";

/** localhost or a private network address (10.x, 172.16–31.x, 192.168.x). */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

/**
 * Development on a phone: the app is loaded from Metro on the developer's computer, so use the address
 * Metro was reached on for an API that runs on that same computer. Otherwise sign-in breaks with
 * "Cannot reach the server" whenever the computer gets a new Wi-Fi address and `.env` still has the old one.
 * Only local addresses are swapped; a real server URL, a tunnel and release builds are left alone.
 */
function followDevServerHost(url: string): string {
  if (isProductionBuild || Platform.OS === "web") return url;
  const devHost = Constants.expoConfig?.hostUri?.split(":")[0];
  if (!devHost || !LOCAL_HOST.test(devHost)) return url;
  const match = url.match(/^(https?:\/\/)([^/:]+)(.*)$/);
  if (!match || !LOCAL_HOST.test(match[2])) return url;
  return `${match[1]}${devHost}${match[3]}`;
}

/** Android emulator cannot reach the host via localhost — use 10.0.2.2. */
function rewriteLocalhostForAndroidEmulator(url: string): string {
  if (Platform.OS !== "android") return url;
  return url.replace("://localhost", "://10.0.2.2").replace("://127.0.0.1", "://10.0.2.2");
}

export function resolveApiRoot(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, "");
  const root = configured || (isProductionBuild ? "/api/v1" : LOCAL_DEV_API_ROOT);
  return rewriteLocalhostForAndroidEmulator(followDevServerHost(root));
}

function mockAuthFlag(): string | undefined {
  return process.env.EXPO_PUBLIC_USE_MOCK_AUTH?.trim().toLowerCase();
}

/**
 * Mock auth / static market demo.
 * Local dev defaults to the real API at localhost:8000 (no `.env` required).
 * Set `EXPO_PUBLIC_USE_MOCK_AUTH=true` only when the backend is down.
 */
export function isMockAuthEnabled(): boolean {
  if (isProductionBuild) return false;
  const flag = mockAuthFlag();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return false;
}

/** Match backend OTP_ENABLED — default off for local/dev (no email code step in the app). */
export function isOtpEnabled(): boolean {
  const flag = process.env.EXPO_PUBLIC_OTP_ENABLED?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return false;
}