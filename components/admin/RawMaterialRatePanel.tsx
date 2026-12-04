import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useRawMaterialRateStore } from "../../store/useRawMaterialRateStore";
import { getApiErrorMessage } from "../../utils/apiErrors";
import { RAW_MATERIAL_GROUPS, type RawMaterialGroupId } from "../../utils/rawMaterials";
import { useLanguage } from "../../utils/i18n";

const REGULAR = "Poppins_400Regular";
const MEDIUM = "Poppins_500Medium";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

function RateRow({
  id,
  name,
  price,
  onSave,
}: {
  id: string;
  name: string;
  price: number;
  onSave: (id: string, price: number) => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const [draft, setDraft] = useState(String(price));
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = Number(draft);
  const canSave = draft.trim().length > 0 && Number.isFinite(next) && next >= 0 && next !== price && !busy;

  return (
    <View
      style={{
        gap: 6,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 12,
        backgroundColor: colors.card,
        paddingHorizontal: 12,
        paddingVertical: 10,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>
          {t(name)}
        </Text>
        <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
          {t("Now")} ₹{n(String(price))}
        </Text>
        <Text style={{ color: colors.ink, fontFamily: MEDIUM, fontSize: 13 }}>₹</Text>
        <TextInput
          accessibilityLabel={`${t(name)} ${t("rate per kg")}`}
          keyboardType="decimal-pad"
          onChangeText={(value) => {
            setDraft(value.replace(/[^\d.]/g, ""));
            setSaved(false);
          }}
          style={{
            width: 72,
            minHeight: 40,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 10,
            backgroundColor: colors.cardSoft,
            paddingHorizontal: 10,
            color: colors.ink,
            fontFamily: SEMIBOLD,
            fontSize: 13,
            textAlign: "right",
          }}
          value={draft}
        />
        <Pressable
          accessibilityLabel={`${t("Save")} ${t(name)}`}
          accessibilityRole="button"
          disabled={!canSave}
          onPress={() => {
            setBusy(true);
            setError(null);
            void onSave(id, next)
              .then(() => setSaved(true))
              .catch((err: unknown) => {
                setSaved(false);
                setError(getApiErrorMessage(err) || t("Could not save this rate. Try again."));
              })
              .finally(() => setBusy(false));
          }}
          style={{
            minHeight: 40,
            minWidth: 64,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 10,
            backgroundColor: canSave ? "#15803D" : colors.line,
            paddingHorizontal: 12,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 12 }}>
            {saved && !canSave ? t("Saved") : t("Save")}
          </Text>
        </Pressable>
      </View>
      {error ? <Text style={{ color: "#B91C1C", fontFamily: REGULAR, fontSize: 11 }}>{error}</Text> : null}
    </View>
  );
}

const ADMIN_GROUP_ORDER: RawMaterialGroupId[] = ["protein", "energy", "fiber"];

function GroupCard({
  title,
  countLabel,
  children,
  wide,
}: {
  title: string;
  countLabel: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        alignSelf: "stretch",
        flexGrow: wide ? 0 : 1,
        flexShrink: 1,
        flexBasis: wide ? undefined : 260,
        minWidth: wide ? undefined : 220,
        gap: 8,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 16,
        backgroundColor: colors.cardSoft,
        padding: 12,
      }}
    >
      <Text
        style={{
          color: colors.primary,
          fontFamily: BOLD,
          fontSize: 14,
          textTransform: "uppercase",
          letterSpacing: 0.3,
        }}
      >
        {title}
      </Text>
      <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>{countLabel}</Text>
      {children}
    </View>
  );
}

export function RawMaterialRatePanel() {
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const { width } = useWindowDimensions();
  const proteinTwoCol = width >= 900;
  const items = useRawMaterialRateStore((state) => state.items);
  const updateRate = useRawMaterialRateStore((state) => state.updateRate);

  useEffect(() => {
    void useRawMaterialRateStore.getState().load().catch(() => undefined);
  }, []);

  const cards = ADMIN_GROUP_ORDER.map((id) => {
    const group = RAW_MATERIAL_GROUPS.find((item) => item.id === id);
    const rows = items.filter((item) => item.group === id);
    if (!group || !rows.length) return null;
    return { group, rows };
  }).filter((card): card is NonNullable<typeof card> => card != null);

  const protein = cards.find((card) => card.group.id === "protein");
  const rest = cards.filter((card) => card.group.id !== "protein");

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11, lineHeight: 16 }}>
        {t("These ₹/kg rates are saved for every farmer.")}
      </Text>

      {protein ? (
        <GroupCard countLabel={`${n(String(protein.rows.length))} ${t("rates")}`} title={t(protein.group.title)} wide>
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 380 }} contentContainerStyle={{ paddingBottom: 4 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>
            {protein.rows.map((item) => (
              <View
                key={item.id}
                style={{
                  width: proteinTwoCol ? "50%" : "100%",
                  paddingHorizontal: 4,
                  paddingBottom: 8,
                }}
              >
                <RateRow id={item.id} name={item.name} onSave={updateRate} price={item.price} />
              </View>
            ))}
          </View>
          </ScrollView>
        </GroupCard>
      ) : null}

      {rest.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 12 }}>
          {rest.map((card) => (
            <GroupCard
              key={card.group.id}
              countLabel={`${n(String(card.rows.length))} ${t("rates")}`}
              title={t(card.group.title)}
            >
              <View style={{ gap: 8 }}>
                {card.rows.map((item) => (
                  <RateRow key={item.id} id={item.id} name={item.name} onSave={updateRate} price={item.price} />
                ))}
              </View>
            </GroupCard>
          ))}
        </View>
      ) : null}
    </View>
  );
}
