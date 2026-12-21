import { useWindowDimensions } from "react-native";
import { useShellStore } from "../store/useShellStore";

export const SIDEBAR_BREAKPOINT = 768;
/** Compact desktop nav — leave room for Farm Mitra + raw materials. */
export const SIDEBAR_WIDTH = 176;

/** Widest a page's content gets on desktop. Pages fill the space next to the sidebar up to this width. */
export const PAGE_MAX_WIDTH = 1600;
/** Left/right page padding inside the scroll view (matches paddingHorizontal: 18). */
export const PAGE_GUTTER = 18;

/** Content width for a page, shared so every screen has the same gap next to the sidebar. */
export function pageContentWidth(width: number, gutter = PAGE_GUTTER): number {
  return Math.min(Math.max(0, width - gutter * 2), PAGE_MAX_WIDTH);
}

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
    /** Phones get a bottom tab bar, which already sits above the home indicator / gesture bar. */
    bottomTabBar: viewportWidth < SIDEBAR_BREAKPOINT,
  };
}
