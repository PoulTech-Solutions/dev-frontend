import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { googleAuthEnv } from "../config/googleAuth";
import { isMockAuthEnabled, useGoogleLogin } from "./useAuth";

function nativeClientConfigured(): boolean {
  if (Platform.OS === "android") {
    return Boolean(googleAuthEnv.androidClientId && googleAuthEnv.webClientId);
  }
  if (Platform.OS === "ios") {
    return Boolean(googleAuthEnv.iosClientId && googleAuthEnv.webClientId);
  }
  return Boolean(googleAuthEnv.webClientId);
}

/**
 * Native Google Sign-In (Android / iOS).
 * Browser OAuth via expo-auth-session is blocked by Google on Android
 * (Error 400: invalid_request / OAuth policy) — use Play Services instead.
 * Web stays on GIS in `useGoogleAuth.web.ts`.
 */
export function useGoogleAuth() {
  const hasClientId = nativeClientConfigured();
  const googleLogin = useGoogleLogin();
  const [isPrompting, setIsPrompting] = useState(false);
  const configuredRef = useRef(false);

  useEffect(() => {
    if (!hasClientId || isMockAuthEnabled || configuredRef.current) return;
    GoogleSignin.configure({
      webClientId: googleAuthEnv.webClientId,
      offlineAccess: false,
      scopes: ["openid", "profile", "email"],
    });
    configuredRef.current = true;
  }, [hasClientId]);

  const signInWithGoogle = async () => {
    if (isMockAuthEnabled) return googleLogin.mutateAsync("mock-google-id-token");
    if (!hasClientId) {
      throw new Error(
        Platform.OS === "android"
          ? "Google Sign-In is not set up on this build. Android and Web client IDs are required."
          : "Google Sign-In is not set up on this build. iOS and Web client IDs are required.",
      );
    }

    setIsPrompting(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) {
        return null;
      }
      const idToken = response.data.idToken;
      if (!idToken) {
        throw new Error(
          "Google did not return an ID token. Confirm the Web client ID matches the backend GOOGLE_CLIENT_ID.",
        );
      }
      return await googleLogin.mutateAsync(idToken);
    } catch (error) {
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.SIGN_IN_CANCELLED) return null;
        if (error.code === statusCodes.IN_PROGRESS) {
          throw new Error("Google Sign-In is already in progress.");
        }
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          throw new Error("Google Play Services is missing or out of date on this device.");
        }
      }
      const raw = error instanceof Error ? error.message : String(error);
      if (/invalid_request|OAuth 2\.0 policy|Access blocked/i.test(raw)) {
        throw new Error(
          "Google blocked this sign-in method. Rebuild the app after installing native Google Sign-In, and confirm the Android OAuth client package + SHA-1 in Google Cloud.",
        );
      }
      throw error instanceof Error ? error : new Error(raw);
    } finally {
      setIsPrompting(false);
    }
  };

  return {
    signInWithGoogle,
    isLoading: isPrompting || googleLogin.isPending,
    isConfigured: hasClientId || isMockAuthEnabled,
  };
}
