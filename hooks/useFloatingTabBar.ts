import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppLayout } from "./useAppLayout";

export const FLOATING_TAB_BAR_HEIGHT = 64;

/**
 * On iPhone the bottom tab bar floats over the screen as a glass capsule (the iOS 26 look),
 * so screen content scrolls underneath it. Screens add `contentInset` to the bottom padding of
 * their scroll content (and anything pinned to the bottom) so nothing ends up hidden behind it.
 * Everywhere else the bar sits in the layout and `contentInset` is 0.
 */
export function useFloatingTabBar() {
  const { bottomTabBar } = useAppLayout();
  const insets = useSafeAreaInsets();
  const floating = bottomTabBar && Platform.OS === "ios";
  // Sits inside the home-indicator area on Face ID iPhones, like the system tab bar.
  const bottom = Math.max(insets.bottom - 12, 12);
  return {
    floating,
    bottom,
    contentInset: floating ? FLOATING_TAB_BAR_HEIGHT + bottom + 12 : 0,
  };
}
