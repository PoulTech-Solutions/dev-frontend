import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter, type Href } from "expo-router";
import { useEffect } from "react";
import { AppMobileHeader, AppScreenHeader, AppTabBar } from "../../components/navigation/AppTabBar";
import { useAppLayout } from "../../hooks/useAppLayout";
import { useAuthStore } from "../../store/useAuthStore";
import { useLanguage } from "../../utils/i18n";

// Expo Router 58 reads the initial tab from here; the <Tabs initialRouteName> prop is ignored.
export const unstable_settings = { anchor: "dashboard" };

// Where the header back button goes on each screen. Anything not listed goes to Home,
// matching the system back button (backBehavior "initialRoute").
const BACK_TO: Record<string, Href> = {
  "(farm)/shed-book": "/(tabs)/(farm)/records",
};

export default function TabLayout() {
  const router = useRouter();
  const { t } = useLanguage();
  const { sidebarVisible: showSidebar } = useAppLayout();
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    if (isHydrated && !isAuthenticated) {
      router.replace("/(auth)/login");
    }
  }, [isAuthenticated, isHydrated, router]);

  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        headerShown: !showSidebar,
        // Phones: the full app header only on Home; other screens get a back button and their title.
        header: ({ options, route }) =>
          showSidebar ? null : (
            <AppScreenHeader
              title={typeof options.headerTitle === "string" ? options.headerTitle : (options.title ?? "")}
              backTo={BACK_TO[route.name] ?? "/(tabs)/dashboard"}
            />
          ),
        tabBarPosition: showSidebar ? "left" : "bottom",
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          header: () => (showSidebar ? null : <AppMobileHeader />),
          title: t("Home"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="(farm)/records"
        options={{
          title: t("My Farm"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="leaf-outline" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="(marketplace)/feed"
        options={{
          title: t("Market"),
          headerTitle: t("Marketplace"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="storefront-outline" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="(services)/booking"
        options={{
          title: t("Services"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="medkit-outline" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="(wallet)/index"
        options={{
          title: t("Wallet"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen name="profile" options={{ href: null, title: t("Settings") }} />
      <Tabs.Screen name="(farm)/billing" options={{ href: null, title: t("Bill Book") }} />
      <Tabs.Screen name="(farm)/shed-book" options={{ href: null, title: t("Record book") }} />
      <Tabs.Screen name="market-updates" options={{ href: null, title: t("Poultry info & updates") }} />
    </Tabs>
  );
}
