import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";

const REGULAR = "Poppins_400Regular";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

type ModuleCard = {
  id: number;
  title: string;
  subtitle?: string;
  footer?: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  background: string;
  href?: Href;
};

const MODULES: ModuleCard[] = [
  {
    id: 1,
    title: "Farm Record Books",
    subtitle: "Open My Farm to manage sheds and flock records",
    icon: "book-outline",
    color: "#0369A1",
    background: "#E0F2FE",
    href: "/(tabs)/(farm)/records",
  },
  {
    id: 2,
    title: "Feed formulation & feed cost",
    subtitle: "₹ / kg / bird / eggs",
    icon: "nutrition-outline",
    color: "#B45309",
    background: "#FEF3C7",
    href: "/(tabs)/(farm)/feed-formulation",
  },
  {
    id: 3,
    title: "Bill Book",
    subtitle: "Customize invoices to your farm name",
    footer: "Share to WhatsApp",
    icon: "receipt-outline",
    color: "#1D4ED8",
    background: "#DBEAFE",
    href: "/(tabs)/(farm)/billing",
  },
  {
    id: 4,
    title: "Salary & other expenses",
    icon: "wallet-outline",
    color: "#7C3AED",
    background: "#EDE9FE",
    href: "/(tabs)/(farm)/salary-expenses",
  },
  {
    id: 5,
    title: "Purchase / sales details & stocks",
    icon: "cube-outline",
    color: "#0F766E",
    background: "#CCFBF1",
  },
  {
    id: 6,
    title: "Income & expense",
    subtitle: "My sales Excel sheet",
    icon: "stats-chart-outline",
    color: "#C2410C",
    background: "#FFEDD5",
  },
  {
    id: 7,
    title: "Flock assessment",
    subtitle: "Production and liveability by age week",
    footer: "HHE · Total feed · Feed/egg · Profit",
    icon: "analytics-outline",
    color: "#15803D",
    background: "#DCFCE7",
  },
  {
    id: 8,
    title: "Profit & loss",
    subtitle: "Total profit · Net margin · Total loss · Break-even",
    icon: "pie-chart-outline",
    color: "#BE123C",
    background: "#FFE4E6",
  },
];

export function FarmMitraModulesGrid() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useLanguage();

  // Match Services module grid: always 2 cards per row (phone + web).
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
      {MODULES.map((module) => {
        const active = Boolean(module.href);

        return (
          <View key={module.id} style={{ width: "50%", padding: 5 }}>
            <Pressable
              accessibilityLabel={active ? t(module.title) : `${t(module.title)}. ${t("Coming soon")}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: !active }}
              disabled={!active}
              onPress={() => {
                if (module.href) router.push(module.href);
              }}
              style={{
                minHeight: 132,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.line,
                backgroundColor: active ? colors.card : colors.cardSoft,
                padding: 12,
                opacity: active ? 1 : 0.48,
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: module.background,
                }}
              >
                <Ionicons color={module.color} name={module.icon} size={20} />
              </View>

              <Text
                numberOfLines={2}
                style={{
                  marginTop: 10,
                  color: colors.ink,
                  fontFamily: BOLD,
                  fontSize: 13,
                  lineHeight: 18,
                  textTransform: "uppercase",
                }}
              >
                {t(module.title)}
              </Text>

              {module.subtitle ? (
                <Text
                  numberOfLines={2}
                  style={{ marginTop: 4, color: colors.muted, fontFamily: REGULAR, fontSize: 11, lineHeight: 15 }}
                >
                  {t(module.subtitle)}
                </Text>
              ) : null}

              {active ? (
                <View style={{ marginTop: "auto", paddingTop: 8, flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ color: "#15803D", fontFamily: SEMIBOLD, fontSize: 12 }}>
                    {module.footer ? t(module.footer) : t("Open")}
                  </Text>
                  <Ionicons color="#15803D" name="chevron-forward" size={14} style={{ marginLeft: 2 }} />
                </View>
              ) : (
                <View
                  style={{
                    marginTop: "auto",
                    paddingTop: 8,
                    alignSelf: "flex-start",
                    borderRadius: 999,
                    backgroundColor: "#E2E8F0",
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ color: "#64748B", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Coming soon")}</Text>
                </View>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
