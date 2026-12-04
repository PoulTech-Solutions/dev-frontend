import { useWindowDimensions } from "react-native";
import { useShellStore } from "../store/useShellStore";

export const SIDEBAR_BREAKPOINT = 768;
/** Compact desktop nav — leave room for Farm Mitra + raw materials. */
export const SIDEBAR_WIDTH = 176;

export function useAppLayout() {
  const { width: viewportWidth } = useWindowDimensions();
  const sidebarOpen = useShellStore((state) => state.sidebarOpen);
  const sidebarVisible = viewportWidth >= SIDEBAR_BREAKPOINT && sidebarOpen;
  const sidebarWidth = sidebarVisible ? SIDEBAR_WIDTH : 0;

  return {
    viewportWidth,
    width: Math.max(0, viewportWidth - sidebarWidth),
    sidebarVisible,
    sidebarWidth,
  };
}
