import { Platform } from "react-native";

/**
 * A referral code typed at signup, kept on this device until the new account signs in
 * and the code can be applied (the signup API does not take it). Keyed by email so a
 * different account on the same device never picks it up.
 */
const KEY = "poultech_pending_referral";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

type Pending = { email: string; code: string; savedAt: number };

async function read(): Promise<Pending | null> {
  try {
    let raw: string | null;
    if (Platform.OS === "web") {
      raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    } else {
      const SecureStore = await import("expo-secure-store");
      raw = await SecureStore.getItemAsync(KEY);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Pending;
    if (!parsed?.email || !parsed?.code || Date.now() - parsed.savedAt > MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function savePendingReferral(email: string, code: string): Promise<void> {
  const value: Pending = { email: email.trim().toLowerCase(), code, savedAt: Date.now() };
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(KEY, JSON.stringify(value));
      return;
    }
    const SecureStore = await import("expo-secure-store");
    await SecureStore.setItemAsync(KEY, JSON.stringify(value));
  } catch {
    /* non-fatal: the farmer can still add the code in Wallet */
  }
}

export async function takePendingReferral(email: string | null | undefined): Promise<string | null> {
  if (!email) return null;
  const pending = await read();
  if (!pending || pending.email !== email.trim().toLowerCase()) return null;
  return pending.code;
}

export async function clearPendingReferral(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.removeItem(KEY);
      return;
    }
    const SecureStore = await import("expo-secure-store");
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* ignore */
  }
}
