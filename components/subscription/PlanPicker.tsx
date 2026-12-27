import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import {
  farmLimitLabel,
  formatPaiseInr,
  planPeriodLabel,
  type BillingPlan,
} from "../../services/platformBillingService";
import { planFeatureLines } from "../../utils/planFeatures";
import { SUBSCRIPTION_PLANS, type SubscriptionPlanId } from "../../utils/subscriptionPlans";
import { useLanguage } from "../../utils/i18n";

const TONES = [
  { color: "#0369A1", background: "#E0F2FE" },
  { color: "#15803D", background: "#DCFCE7" },
  { color: "#B45309", background: "#FEF3C7" },
] as const;

function toneFor(code: string, index: number) {
  if (/advance|pro|plus/i.test(code)) return TONES[1];
  if (/basic|starter/i.test(code)) return TONES[0];
  return TONES[index % TONES.length];
}

function featureLines(plan: BillingPlan): string[] {
  const farms = farmLimitLabel(plan.farm_limit);
  const lines = planFeatureLines(plan.features, 5);
  if (lines.length) return [farms, ...lines];
  return [farms, "Farm Mitra access"];
}

/** Local demo plans (mock auth) — same UX as API plans. */
export function PlanPicker({
  selected,
  onSelect,
  plans,
  loading,
  purchasingId,
}: {
  selected?: string;
  onSelect: (planId: string) => void;
  plans?: BillingPlan[];
  loading?: boolean;
  purchasingId?: string | null;
}) {
  const { t, n } = useLanguage();
  const { colors } = useAppTheme();

  if (loading) {
    return (
      <View style={{ paddingVertical: 16, alignItems: "center" }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (plans?.length) {
    return (
      <View style={{ gap: 12 }}>
        {plans.map((plan, index) => {
          const tone = toneFor(plan.code, index);
          const active = selected === plan.id;
          const busy = purchasingId === plan.id;
          return (
            <Pressable
              key={plan.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active, busy }}
              disabled={Boolean(purchasingId)}
              className="cursor-pointer"
              onPress={() => onSelect(plan.id)}
              style={{
                borderWidth: 2,
                borderColor: active ? tone.color : colors.line,
                borderRadius: 18,
                backgroundColor: active ? tone.background : colors.cardSoft,
                padding: 14,
                opacity: purchasingId && !busy ? 0.55 : 1,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: tone.color, fontFamily: "Poppins_700Bold", fontSize: 17 }}>
                    {plan.name}
                  </Text>
                  <Text
                    style={{
                      marginTop: 2,
                      color: colors.muted,
                      fontFamily: "Poppins_400Regular",
                      fontSize: 13,
                    }}
                  >
                    {plan.description || t("Farm Mitra subscription")}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  {plan.discount_percent ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text
                        style={{
                          color: colors.muted,
                          fontFamily: "Poppins_400Regular",
                          fontSize: 12,
                          textDecorationLine: "line-through",
                        }}
                      >
                        {formatPaiseInr(plan.price_paise)}
                      </Text>
                      <View style={{ borderRadius: 6, backgroundColor: "#DC2626", paddingHorizontal: 6, paddingVertical: 2 }}>
                        <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 10 }}>
                          {plan.discount_percent}% {t("OFF")}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                    {formatPaiseInr(plan.offer_price_paise ?? plan.price_paise)}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                    {t(planPeriodLabel(String(plan.interval)))}
                  </Text>
                  <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                    {t("+ GST at checkout")}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator color={tone.color} style={{ marginLeft: 8 }} />
                ) : active ? (
                  <Ionicons color={tone.color} name="checkmark-circle" size={22} style={{ marginLeft: 8 }} />
                ) : null}
              </View>
              <View style={{ marginTop: 12, gap: 6 }}>
                {featureLines(plan).map((feature) => (
                  <View key={feature} style={{ flexDirection: "row", alignItems: "center" }}>
                    <Ionicons color={tone.color} name="checkmark" size={16} />
                    <Text
                      style={{
                        marginLeft: 8,
                        color: colors.ink,
                        fontFamily: "Poppins_500Medium",
                        fontSize: 13,
                        textTransform: "capitalize",
                      }}
                    >
                      {t(feature)}
                    </Text>
                  </View>
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {SUBSCRIPTION_PLANS.map((plan) => {
        const active = selected === plan.id;
        return (
          <Pressable
            key={plan.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            className="cursor-pointer"
            onPress={() => onSelect(plan.id)}
            style={{
              borderWidth: 2,
              borderColor: active ? plan.color : colors.line,
              borderRadius: 18,
              backgroundColor: active ? plan.background : colors.cardSoft,
              padding: 14,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: plan.color, fontFamily: "Poppins_700Bold", fontSize: 17 }}>
                  {t(plan.name)}
                </Text>
                <Text
                  style={{
                    marginTop: 2,
                    color: colors.muted,
                    fontFamily: "Poppins_400Regular",
                    fontSize: 13,
                  }}
                >
                  {t(plan.summary)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                  ₹{n(plan.price)}
                </Text>
                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                  {t(plan.period)}
                </Text>
              </View>
              {active ? (
                <Ionicons color={plan.color} name="checkmark-circle" size={22} style={{ marginLeft: 8 }} />
              ) : null}
            </View>
            <View style={{ marginTop: 12, gap: 6 }}>
              {plan.features.map((feature) => (
                <View key={feature} style={{ flexDirection: "row", alignItems: "center" }}>
                  <Ionicons color={plan.color} name="checkmark" size={16} />
                  <Text
                    style={{
                      marginLeft: 8,
                      color: colors.ink,
                      fontFamily: "Poppins_500Medium",
                      fontSize: 13,
                    }}
                  >
                    {t(feature)}
                  </Text>
                </View>
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export type { SubscriptionPlanId };
