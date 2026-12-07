import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useAppLayout } from "../../hooks/useAppLayout";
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
  wide?: boolean;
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
    wide: true,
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

function FlockSpark() {
  const bars = [28, 42, 36, 55, 48, 62, 58, 70];
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height: 42, marginTop: 8 }}>
      {bars.map((height, index) => (
        <View
          key={`bar-${index}`}
          style={{
            flex: 1,
            height,
            borderRadius: 4,
            backgroundColor: index % 2 === 0 ? "#86EFAC" : "#4ADE80",
          }}
        />
      ))}
    </View>
  );
}

export function FarmMitraModulesGrid() {
  const router = useRouter();
  const { width } = useAppLayout();
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const columns = width >= 980 ? 3 : width >= 640 ? 2 : 1;

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
      {MODULES.map((module) => {
        const active = Boolean(module.href);
        const span = module.wide && columns > 1 ? Math.min(2, columns) : 1;
        const cardWidth = `${(100 / columns) * span}%` as `${number}%`;

        return (
          <View key={module.id} style={{ width: cardWidth, padding: 6 }}>
            <Pressable
              accessibilityLabel={active ? t(module.title) : `${t(module.title)}. ${t("Coming soon")}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: !active }}
              disabled={!active}
              onPress={() => {
                if (module.href) router.push(module.href);
              }}
              style={{
                minHeight: module.wide ? 148 : 128,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.line,
                borderRadius: 16,
                backgroundColor: active ? colors.card : colors.cardSoft,
                padding: 14,
                gap: 6,
                opacity: active ? 1 : 0.48,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: module.background,
                  }}
                >
                  <Ionicons color={module.color} name={module.icon} size={18} />
                </View>
                <Text style={{ flex: 1, minWidth: 0, color: colors.primary, fontFamily: BOLD, fontSize: 14, lineHeight: 19 }}>
                  {t(module.title)}
                </Text>
                {active ? <Ionicons color={colors.accent} name="chevron-forward" size={16} /> : null}
              </View>

              {module.subtitle ? (
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12, lineHeight: 17 }}>
                  {t(module.subtitle)}
                </Text>
              ) : null}

              {module.id === 7 ? <FlockSpark /> : null}

              {active && module.footer ? (
                <Text style={{ marginTop: "auto", color: module.color, fontFamily: SEMIBOLD, fontSize: 11 }}>
                  {t(module.footer)}
                </Text>
              ) : null}

              {!active ? (
                <View
                  style={{
                    marginTop: "auto",
                    alignSelf: "flex-start",
                    borderRadius: 999,
                    backgroundColor: "#E2E8F0",
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ color: "#64748B", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Coming soon")}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
