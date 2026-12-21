import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "../ui/BottomSheet";
import { GLASS_HAS_OWN_SHADOW, GlassSurface } from "../ui/GlassSurface";
import { SIDEBAR_BREAKPOINT, SIDEBAR_WIDTH, useAppLayout } from "../../hooks/useAppLayout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { isMockAuthEnabled } from "../../hooks/useAuth";
import { FLOATING_TAB_BAR_HEIGHT, useFloatingTabBar } from "../../hooks/useFloatingTabBar";
import { useKeyboardVisible } from "../../hooks/useKeyboardVisible";
import { useBillingPlans, useMySubscription } from "../../hooks/usePlatformBilling";
import { useAuthStore } from "../../store/useAuthStore";
import { useShellStore } from "../../store/useShellStore";
import { useSubscriptionStore } from "../../store/useSubscriptionStore";
import { firstName, fullName } from "../../utils/displayName";
import { planById } from "../../utils/subscriptionPlans";
import { useLanguage } from "../../utils/i18n";

function usePlanBadge() {
  const planId = useSubscriptionStore((state) => state.planId);
  const local = planById(planId);
  const liveSubscription = useMySubscription(!isMockAuthEnabled);
  const livePlans = useBillingPlans(!isMockAuthEnabled);
  const livePlan = livePlans.data?.find((item) => item.id === liveSubscription.data?.plan_id);
  if (!isMockAuthEnabled && livePlans.data?.length) {
    if (livePlan) {
      return {
        name: livePlan.name,
        color: /advance|pro/i.test(livePlan.code) ? "#15803D" : "#0369A1",
        background: /advance|pro/i.test(livePlan.code) ? "#DCFCE7" : "#E0F2FE",
      };
    }
    return { name: "No plan", color: "#64748B", background: "#F1F5F9" };
  }
  return { name: local.name, color: local.color, background: local.background };
}

const ACTIVE = "#16A34A";

function UserAvatar({ name, photoUri, size = 38 }: { name?: string; photoUri?: string; size?: number }) {
  const { colors } = useAppTheme();
  if (photoUri) {
    return <Image contentFit="cover" source={{ uri: photoUri }} style={{ width: size, height: size, borderRadius: 12 }} />;
  }
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.promoBg }}>
      <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: size * 0.37 }}>
        {(name ?? "?").slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

const APP_ROUTES = [
  { name: "Home", route: "/(tabs)/dashboard", icon: "grid-outline" },
  { name: "My Farm", route: "/(tabs)/(farm)/records", icon: "leaf-outline" },
  { name: "Market", route: "/(tabs)/(marketplace)/feed", icon: "storefront-outline" },
  { name: "Services", route: "/(tabs)/(services)/booking", icon: "medkit-outline" },
  { name: "Wallet", route: "/(tabs)/(wallet)", icon: "wallet-outline" },
] as const;

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Phone bottom tab bar. `routes` are the tab routes that light up the tab; the first one is where it goes.
 * "More" has no route: it opens the menu sheet.
 */
const PHONE_TABS: { label: string; icon: IoniconName; activeIcon: IoniconName; routes: string[] }[] = [
  { label: "Home", icon: "grid-outline", activeIcon: "grid", routes: ["dashboard"] },
  { label: "My Farm", icon: "leaf-outline", activeIcon: "leaf", routes: ["(farm)/records", "(farm)/billing", "(farm)/shed-book"] },
  { label: "Market", icon: "storefront-outline", activeIcon: "storefront", routes: ["(marketplace)/feed"] },
  { label: "Rates", icon: "trending-up-outline", activeIcon: "trending-up", routes: ["market-updates"] },
  { label: "More", icon: "ellipsis-horizontal-circle-outline", activeIcon: "ellipsis-horizontal-circle", routes: [] },
];
/** Screens that only the "More" sheet links to; the More tab lights up on them. */
const MORE_ROUTES = ["profile", "(services)/booking", "(wallet)/index"];

const MENU_SECTIONS: { title: string; items: { label: string; icon: IoniconName; href: Href }[] }[] = [
  {
    title: "Go to",
    items: [
      { label: "Bill Book", icon: "receipt-outline", href: "/(tabs)/(farm)/billing" },
      { label: "Services", icon: "medkit-outline", href: "/(tabs)/(services)/booking" },
      { label: "Wallet", icon: "wallet-outline", href: "/(tabs)/(wallet)" },
    ],
  },
  {
    title: "Account & help",
    items: [
      { label: "Settings", icon: "settings-outline", href: "/(tabs)/profile" },
      { label: "Contact Us", icon: "chatbubbles-outline", href: "/company/contact" },
      { label: "Report Issue", icon: "warning-outline", href: "/company/contact" },
    ],
  },
];

/** Phone navigation menu as a bottom sheet (More tab and the Home ☰ button). */
/** Pressable with a plain style object: NativeWind's JSX wrapper does not apply function styles here.
 *  iOS has no ripple, so `pressedStyle` is laid on top while a finger is down. */
function Touchable({
  children,
  pressedStyle,
  style,
  ...props
}: Omit<PressableProps, "style" | "children"> & { children: ReactNode; pressedStyle?: ViewStyle; style: StyleProp<ViewStyle> }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...props}
      onPressIn={(event) => {
        setPressed(true);
        props.onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        props.onPressOut?.(event);
      }}
      style={[style, pressed && Platform.OS === "ios" ? pressedStyle : null]}
    >
      {children}
    </Pressable>
  );
}

function AppMenuSheet() {
  const router = useRouter();
  const menuOpen = useShellStore((state) => state.menuOpen);
  const setMenuOpen = useShellStore((state) => state.setMenuOpen);
  const user = useAuthStore((store) => store.user);
  const { t } = useLanguage();
  const { colors, isDark } = useAppTheme();
  const plan = usePlanBadge();
  const shownName = firstName(user?.name) || fullName(user?.name) || t("Your profile");

  const go = (href: Href) => {
    setMenuOpen(false);
    router.push(href);
  };

  return (
    <BottomSheet accessibilityLabel={t("Navigation menu")} onClose={() => setMenuOpen(false)} title={t("More")} visible={menuOpen}>
      <Touchable
        accessibilityLabel={`${t("Your profile")}: ${shownName}`}
        accessibilityRole="button"
        android_ripple={{ color: colors.line }}
        onPress={() => go("/(tabs)/profile")}
        pressedStyle={{ opacity: 0.7 }}
        style={{
          minHeight: 64,
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 16,
          backgroundColor: colors.cardSoft,
          paddingHorizontal: 12,
          overflow: "hidden",
        }}
      >
        <UserAvatar name={user?.name} photoUri={user?.photoUri} size={42} />
        <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
          <Text numberOfLines={1} style={{ color: isDark ? colors.ink : "#334155", fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>
            {shownName}
          </Text>
          <Text numberOfLines={1} style={{ marginTop: 1, color: plan.color, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
            {t(plan.name)}
          </Text>
        </View>
        <Ionicons color={colors.muted} name="chevron-forward" size={20} />
      </Touchable>

      {MENU_SECTIONS.map((section) => (
        <View key={section.title} style={{ marginTop: 18 }}>
          <Text
            accessibilityRole="header"
            style={{ marginBottom: 6, marginLeft: 4, color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4 }}
          >
            {t(section.title)}
          </Text>
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: "hidden" }}>
            {section.items.map((item, index) => (
              <Touchable
                key={item.label}
                accessibilityRole="button"
                android_ripple={{ color: colors.line }}
                onPress={() => go(item.href)}
                pressedStyle={{ backgroundColor: colors.cardSoft }}
                style={{
                  minHeight: 56,
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 14,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.line,
                  backgroundColor: colors.card,
                }}
              >
                <Ionicons color={colors.primary} name={item.icon} size={22} />
                <Text style={{ flex: 1, marginLeft: 14, color: colors.ink, fontFamily: "Poppins_500Medium", fontSize: 15 }}>{t(item.label)}</Text>
                <Ionicons color={colors.muted} name="chevron-forward" size={18} />
              </Touchable>
            ))}
          </View>
        </View>
      ))}
    </BottomSheet>
  );
}

export function AppMobileHeader() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const menuOpen = useShellStore((state) => state.menuOpen);
  const setMenuOpen = useShellStore((state) => state.setMenuOpen);
  const setSidebarOpen = useShellStore((state) => state.setSidebarOpen);
  const user = useAuthStore((store) => store.user);
  const hydratePlan = useSubscriptionStore((state) => state.hydrate);
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const wide = width >= SIDEBAR_BREAKPOINT;

  useEffect(() => {
    if (user?.id) void hydratePlan(user.id);
  }, [hydratePlan, user?.id]);

  return (
    <>
      <View
        style={{
          minHeight: 62 + insets.top,
          flexDirection: "row",
          alignItems: "center",
          paddingTop: insets.top,
          paddingHorizontal: 18,
          backgroundColor: colors.headerBg,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        }}
      >
        <Pressable
          accessibilityLabel={t(wide ? "Open sidebar" : "Open navigation menu")}
          accessibilityRole="button"
          accessibilityState={{ expanded: wide ? undefined : menuOpen }}
          android_ripple={{ color: colors.line, borderless: true, radius: 22 }}
          className="cursor-pointer hover:bg-slate-100"
          hitSlop={4}
          onPress={() => (wide ? setSidebarOpen(true) : setMenuOpen(true))}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, marginLeft: -10, marginRight: 4 }}
        >
          <Ionicons color={colors.primary} name="menu" size={25} />
        </Pressable>
        <Image
          accessibilityLabel="Poultech Solutions logo"
          contentFit="cover"
          source={require("../../assets/images/logo.png")}
          style={{ width: 38, height: 38, borderRadius: 12 }}
        />
        <View style={{ flex: 1, marginLeft: 10, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 15 }}>
            Poultech Solutions
          </Text>
          <Text numberOfLines={1} style={{ marginTop: 1, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
            Farm & marketplace
          </Text>
        </View>
        <Pressable
          accessibilityLabel={t("Notifications")}
          accessibilityRole="button"
          className="cursor-pointer hover:bg-slate-50"
          onPress={() => router.push("/(tabs)/(services)/booking")}
          style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 12 }}
        >
          <Ionicons color={colors.primary} name="notifications-outline" size={20} />
        </Pressable>
        <Pressable
          accessibilityLabel={t("Settings")}
          accessibilityRole="button"
          className="cursor-pointer hover:bg-slate-50"
          onPress={() => router.push("/(tabs)/profile")}
          style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 12, marginLeft: 2 }}
        >
          <Ionicons color={colors.primary} name="settings-outline" size={20} />
        </Pressable>
      </View>
    </>
  );
}

/** Phone header for every screen except Home: back button and the screen's title. */
export function AppScreenHeader({ title, backTo }: { title: string; backTo: Href }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useLanguage();
  const { colors } = useAppTheme();

  return (
    <View
      style={{
        minHeight: 62 + insets.top,
        flexDirection: "row",
        alignItems: "center",
        paddingTop: insets.top,
        paddingHorizontal: 18,
        backgroundColor: colors.headerBg,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
      }}
    >
      <Pressable
        accessibilityLabel={t("Back")}
        accessibilityRole="button"
        className="cursor-pointer hover:bg-slate-100"
        hitSlop={6}
        onPress={() => router.navigate(backTo)}
        style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 12, marginLeft: -8, marginRight: 6 }}
      >
        <Ionicons color={colors.primary} name="arrow-back" size={24} />
      </Pressable>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{ flex: 1, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 17 }}
      >
        {title}
      </Text>
    </View>
  );
}

export function AppTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const user = useAuthStore((store) => store.user);
  const hydratePlan = useSubscriptionStore((state) => state.hydrate);
  const { t } = useLanguage();
  const { colors, isDark } = useAppTheme();
  const { sidebarVisible, bottomTabBar } = useAppLayout();
  const keyboardVisible = useKeyboardVisible();
  const floatingBar = useFloatingTabBar();
  const setSidebarOpen = useShellStore((state) => state.setSidebarOpen);
  const menuOpen = useShellStore((state) => state.menuOpen);
  const setMenuOpen = useShellStore((state) => state.setMenuOpen);
  const plan = usePlanBadge();
  const shownName = firstName(user?.name) || fullName(user?.name) || t("Your profile");

  useEffect(() => {
    if (user?.id) void hydratePlan(user.id);
  }, [hydratePlan, user?.id]);

  const renderTabs = (vertical: boolean) => (
    <View
      style={{
        flex: vertical ? 1 : undefined,
        flexDirection: vertical ? "column" : "row",
        alignItems: vertical ? "stretch" : "center",
        justifyContent: vertical ? "flex-start" : "space-around",
        gap: vertical ? 4 : 0,
      }}
    >
      {state.routes
        .filter((route) => !["profile", "(farm)/billing", "(farm)/shed-book", "market-updates"].includes(route.name))
        .map((route) => {
          const index = state.routes.findIndex((item) => item.key === route.key);
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label =
            typeof options.tabBarLabel === "string" ? options.tabBarLabel : options.title ?? route.name;
          const color = focused ? ACTIVE : colors.muted;
          const onPress = () => {
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };
          const onLongPress = () => emitter.emit({ type: "tabLongPress", target: route.key });
          const icon = options.tabBarIcon?.({ focused, color, size: 20 });

          return (
            <Pressable
              key={route.key}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? String(label)}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              className="cursor-pointer hover:bg-slate-50"
              onLongPress={onLongPress}
              onPress={onPress}
              style={{
                minHeight: vertical ? 44 : 56,
                flex: vertical ? undefined : 1,
                flexDirection: vertical ? "row" : "column",
                alignItems: "center",
                justifyContent: vertical ? "flex-start" : "center",
                borderRadius: vertical ? 12 : 10,
                backgroundColor: focused ? "#F0FDF4" : "transparent",
                paddingHorizontal: vertical ? 14 : 4,
                paddingVertical: vertical ? 10 : 7,
                marginVertical: vertical ? 2 : 0,
              }}
            >
              {icon}
              <Text
                numberOfLines={1}
                style={{
                  flex: vertical ? 1 : undefined,
                  marginLeft: vertical ? 12 : 0,
                  marginTop: vertical ? 0 : 3,
                  color,
                  fontSize: vertical ? 14 : 10,
                  fontWeight: focused ? "600" : "500",
                  textAlign: vertical ? "left" : "center",
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
    </View>
  );

  if (sidebarVisible) {
    return (
      <>
        <View
          style={{
            width: SIDEBAR_WIDTH,
            height: "100%",
            backgroundColor: colors.card,
            borderRightWidth: 1,
            borderRightColor: colors.line,
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 14),
            paddingHorizontal: 16,
          }}
        >
          <Pressable
            accessibilityHint={t("Click the logo or name to close the menu")}
            accessibilityLabel={t("Close sidebar")}
            accessibilityRole="button"
            className="cursor-pointer"
            onPress={() => setSidebarOpen(false)}
            style={{
              minHeight: 72,
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 24,
              borderRadius: 14,
              paddingVertical: 4,
              paddingRight: 4,
            }}
          >
            <Image
              accessibilityLabel="Poultech Solutions logo"
              contentFit="cover"
              source={require("../../assets/images/logo.png")}
              style={{ width: 44, height: 44, borderRadius: 13 }}
            />
            <View style={{ flex: 1, minWidth: 0, marginLeft: 11 }}>
              <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 15 }}>
                Poultech Solutions
              </Text>
              <Text numberOfLines={1} style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                {t("Click to close menu")}
              </Text>
            </View>
          </Pressable>

          {renderTabs(true)}

          <View
            style={{
              minHeight: 76,
              flexDirection: "row",
              alignItems: "center",
              borderTopWidth: 1,
              borderTopColor: colors.line,
              paddingTop: 12,
              gap: 8,
            }}
          >
            <Pressable
              accessibilityLabel={t("Your profile")}
              accessibilityRole="button"
              className="cursor-pointer hover:bg-slate-100"
              onPress={() => router.push("/(tabs)/profile")}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 54,
                flexDirection: "row",
                alignItems: "center",
                borderRadius: 14,
                backgroundColor: colors.cardSoft,
                paddingHorizontal: 8,
              }}
            >
              <UserAvatar name={user?.name} photoUri={user?.photoUri} />
              <View style={{ flex: 1, minWidth: 0, marginLeft: 8 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: isDark ? colors.ink : "#334155", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}
                >
                  {shownName}
                </Text>
                <View
                  style={{
                    marginTop: 3,
                    alignSelf: "flex-start",
                    borderRadius: 8,
                    backgroundColor: plan.background,
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                  }}
                >
                  <Text style={{ color: plan.color, fontFamily: "Poppins_600SemiBold", fontSize: 9 }}>{t(plan.name)}</Text>
                </View>
              </View>
              <Ionicons color={colors.muted} name="chevron-forward" size={18} />
            </Pressable>
          </View>
        </View>
      </>
    );
  }

  if (!bottomTabBar) return null;

  const currentRoute = state.routes[state.index]?.name ?? "";
  const glass = floatingBar.floating;
  // Over glass the pill must stay see-through, and idle tabs use the ink colour (as iOS does) so
  // they stay readable over whatever scrolls underneath.
  const tabActiveBg = glass
    ? isDark
      ? "rgba(34,197,94,0.24)"
      : "rgba(22,163,74,0.14)"
    : isDark
      ? "rgba(34,197,94,0.18)"
      : "#DCFCE7";
  const idleColor = glass ? colors.ink : colors.muted;

  const tabItems = PHONE_TABS.map((tab) => {
    const isMore = tab.routes.length === 0;
    const active = isMore ? menuOpen || MORE_ROUTES.includes(currentRoute) : !menuOpen && tab.routes.includes(currentRoute);
    const route = isMore ? undefined : state.routes.find((item) => item.name === tab.routes[0]);
    const label = t(tab.label);
    const onPress = () => {
      if (isMore) {
        setMenuOpen(true);
        return;
      }
      if (!route) return;
      const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
      if (route.name !== currentRoute && !event.defaultPrevented) navigateToTab(route.key);
    };
    const color = active ? colors.accent : idleColor;
    return (
      <Touchable
        key={tab.label}
        accessibilityLabel={label}
        accessibilityRole={isMore ? "button" : "tab"}
        accessibilityState={{ selected: active }}
        android_ripple={{ color: colors.line, borderless: true, radius: 36 }}
        onLongPress={route ? () => emitter.emit({ type: "tabLongPress", target: route.key }) : undefined}
        onPress={onPress}
        pressedStyle={{ opacity: 0.6 }}
        style={{ flex: 1, minHeight: glass ? FLOATING_TAB_BAR_HEIGHT : 58, alignItems: "center", justifyContent: "center" }}
      >
        <View style={{ width: 56, height: 30, alignItems: "center", justifyContent: "center" }}>
          {/* Mounted fresh on each switch: Android drops the radius when an existing view's fill changes. */}
          {active ? (
            <View
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: 15, backgroundColor: tabActiveBg }}
            />
          ) : null}
          <Ionicons color={color} name={active ? tab.activeIcon : tab.icon} size={22} />
        </View>
        <Text
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          numberOfLines={1}
          style={{
            marginTop: 3,
            color,
            fontFamily: active ? "Poppins_600SemiBold" : "Poppins_500Medium",
            fontSize: glass ? 11 : 12,
          }}
        >
          {label}
        </Text>
      </Touchable>
    );
  });

  if (glass) {
    // iPhone: a glass capsule floating over the screen; screens pad their content with
    // useFloatingTabBar().contentInset so it can scroll out from underneath.
    return (
      <>
        <View
          pointerEvents="box-none"
          style={{ position: "absolute", left: 0, right: 0, bottom: floatingBar.bottom, alignItems: "center", paddingHorizontal: 16 }}
        >
          <View
            accessibilityRole="tablist"
            style={{
              width: "100%",
              maxWidth: 520,
              height: FLOATING_TAB_BAR_HEIGHT,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 6,
              borderRadius: FLOATING_TAB_BAR_HEIGHT / 2,
              ...(GLASS_HAS_OWN_SHADOW
                ? null
                : { shadowColor: "#0F172A", shadowOpacity: isDark ? 0.4 : 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }),
            }}
          >
            <GlassSurface radius={FLOATING_TAB_BAR_HEIGHT / 2} />
            {tabItems}
          </View>
        </View>
        <AppMenuSheet />
      </>
    );
  }

  return (
    <>
      {/* Android resizes the window for the keyboard, which would lift the tab bar above it. */}
      {Platform.OS === "android" && keyboardVisible ? null : (
        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            backgroundColor: colors.card,
            borderTopWidth: 1,
            borderTopColor: colors.line,
            paddingTop: 4,
            paddingBottom: Math.max(insets.bottom, 6),
            paddingHorizontal: 4,
          }}
        >
          {tabItems}
        </View>
      )}
      <AppMenuSheet />
    </>
  );
}
