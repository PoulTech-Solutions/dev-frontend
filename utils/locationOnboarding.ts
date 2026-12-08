import { Platform } from "react-native";

const key = (userId: string) => `poultech_location_onboarding_later:${userId}`;

/** User chose "Later" on the first-login location modal — hide until pincode is saved. */
export async function isLocationOnboardingDismissed(userId: string): Promise<boolean> {
  if (!userId) return true;
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      return localStorage.getItem(key(userId)) === "1";
    }
    const SecureStore = await import("expo-secure-store");
    return (await SecureStore.getItemAsync(key(userId))) === "1";
  } catch {
    return false;
  }
}

export async function dismissLocationOnboarding(userId: string): Promise<void> {
  if (!userId) return;
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem(key(userId), "1");
      return;
    }
    const SecureStore = await import("expo-secure-store");
    await SecureStore.setItemAsync(key(userId), "1");
  } catch {
    /* non-fatal — banner still nudges */
  }
}

export async function clearLocationOnboardingDismissed(userId: string): Promise<void> {
  if (!userId) return;
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.removeItem(key(userId));
      return;
    }
    const SecureStore = await import("expo-secure-store");
    await SecureStore.deleteItemAsync(key(userId));
  } catch {
    /* ignore */
  }
}