import { LogBox } from "react-native";

// Imported by index.ts (the app entry) so it runs before NativeWind loads.
//
// Dev-only warnings from libraries, not app code. Their toast covers the bottom of the
// screen and blocks taps on "Create account" and "Continue as Guest" in dev builds.
// - NativeWind's css-interop touches RN's deprecated ImageBackground at startup.
// - app.json lists two URL schemes on purpose; expo-linking warns that it picked "poultech".
LogBox.ignoreLogs([
  "ImageBackground is deprecated",
  "Linking found multiple possible URI schemes",
  "Using 'poultech'. Ignoring:",
  "Provide the preferred URI scheme",
]);
