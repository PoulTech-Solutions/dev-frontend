import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { StatusBanner } from "../../../components/ui/StatusBanner";
import { pageContentWidth, useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useApplyReferralCode, useWalletEntries, useWalletSummary } from "../../../hooks/useWallet";
import { formatPaiseInr } from "../../../services/platformBillingService";
import {
  normalizeReferralCode,
  REFERRAL_CODE_LENGTH,
  type WalletEntry,
} from "../../../services/walletService";
import { useAuthStore } from "../../../store/useAuthStore";
import { formatApiUserMessage } from "../../../utils/apiErrors";
import { DEMO_WALLET } from "../../../utils/demoData";
import { useLanguage } from "../../../utils/i18n";

const GREEN = "#15803D";
const GREEN_SOLID = "#16A34A";
const GREEN_SOFT = "#F0FDF4";
const NAVY = "#0B2A5B";

const ENTRY_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  referral_reward: "gift-outline",
  referral_welcome: "sparkles-outline",
  referral_reversal: "return-down-back-outline",
  checkout_hold: "ribbon-outline",
  checkout_refund: "refresh-outline",
  admin_credit: "add-circle-outline",
  admin_debit: "remove-circle-outline",
};

async function copyText(text: string) {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  return false;
}

function formatDate(iso: string, language: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(`${language}-IN`, { day: "2-digit", month: "short", year: "numeric" });
}

export default function WalletScreen() {
  const { width } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const { language, t } = useLanguage();
  const pageBg = pageToneColor("navy", isDark, colors.page);
  const contentWidth = pageContentWidth(width);
  const wide = width >= 900;
  const isDemo = useAuthStore((s) => Boolean(s.user?.id?.startsWith("mock-")));

  const summary = useWalletSummary(!isDemo);
  const wallet = summary.data;
  const [showMore, setShowMore] = useState(false);
  const older = useWalletEntries(showMore && Boolean(wallet && wallet.entries_total > wallet.entries.length));
  const applyCode = useApplyReferralCode();

  const [codeInput, setCodeInput] = useState("");
  const [notice, setNotice] = useState<{ text: string; variant: "success" | "error" | "info" } | null>(null);

  const entries: WalletEntry[] = useMemo(() => {
    if (!wallet) return [];
    const extra = older.data?.pages.flatMap((p) => p.items) ?? [];
    const seen = new Set(wallet.entries.map((e) => e.id));
    return [...wallet.entries, ...extra.filter((e) => !seen.has(e.id))];
  }, [wallet, older.data]);
  const hasMore = Boolean(wallet && entries.length < wallet.entries_total);

  const card = {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    backgroundColor: colors.card,
    padding: 20,
  } as const;

  const shareCode = async () => {
    if (!wallet) return;
    setNotice(null);
    const link =
      Platform.OS === "web" && typeof window !== "undefined"
        ? `${window.location.origin}/register?ref=${encodeURIComponent(wallet.referral.code)}`
        : "";
    const message = link ? `${wallet.referral.share_message} ${link}` : wallet.referral.share_message;
    try {
      if (Platform.OS === "web") {
        const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : undefined;
        if (nav?.share) {
          await nav.share({ text: message });
          return;
        }
        if (await copyText(message)) {
          setNotice({ text: t("Invite message copied. Paste it in WhatsApp or SMS."), variant: "success" });
          return;
        }
      }
      await Share.share({ message });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setNotice({ text: t("Could not open sharing. Please try again."), variant: "error" });
    }
  };

  const copyCode = async () => {
    if (!wallet) return;
    try {
      const ok = await copyText(wallet.referral.code);
      setNotice(ok ? { text: t("Referral code copied."), variant: "success" } : null);
      if (!ok) await Share.share({ message: wallet.referral.code });
    } catch {
      setNotice({ text: t("Could not copy. Please select the code and copy it."), variant: "error" });
    }
  };

  const submitCode = () => {
    const code = normalizeReferralCode(codeInput);
    if (code.length !== REFERRAL_CODE_LENGTH) {
      setNotice({ text: t("Referral code has 8 letters and numbers."), variant: "info" });
      return;
    }
    setNotice(null);
    applyCode.mutate(code, {
      onSuccess: () => {
        setCodeInput("");
        setNotice({
          text: t("Code added. You both get your reward when you buy your first plan."),
          variant: "success",
        });
      },
      onError: (err) =>
        setNotice({
          text: formatApiUserMessage(err, t, { fallback: t("Could not add this code. Try again.") }),
          variant: "error",
        }),
    });
  };

  const balanceCard = (balancePaise: number, heldPaise: number, earnedPaise: number, demo: boolean) => (
    <View style={{ overflow: "hidden", borderRadius: 22, backgroundColor: NAVY, padding: 22, flex: wide ? 1 : undefined }}>
      <View
        pointerEvents="none"
        style={{ position: "absolute", right: -40, top: -60, width: 190, height: 190, borderRadius: 100, backgroundColor: "rgba(34,197,94,0.14)" }}
      />
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "rgba(255,255,255,0.14)" }}>
          <Ionicons color="#FFFFFF" name="wallet-outline" size={21} />
        </View>
        <Text style={{ marginLeft: 11, color: "rgba(255,255,255,0.82)", fontFamily: "Poppins_500Medium", fontSize: 13 }}>
          {t("Available balance")}
        </Text>
      </View>
      <Text style={{ marginTop: 18, color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 32 }}>
        {formatPaiseInr(balancePaise)}
      </Text>
      {heldPaise > 0 ? (
        <Text style={{ marginTop: 4, color: "#FDE68A", fontFamily: "Poppins_400Regular", fontSize: 11 }}>
          {t("{amount} reserved for a plan payment in progress").replace("{amount}", formatPaiseInr(heldPaise))}
        </Text>
      ) : null}
      <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)", paddingTop: 12 }}>
        <Ionicons color="#86EFAC" name="trending-up-outline" size={16} />
        <Text style={{ marginLeft: 6, color: "rgba(255,255,255,0.78)", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
          {t("Earned from referrals")}
        </Text>
        <Text style={{ marginLeft: "auto", color: "#86EFAC", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
          {formatPaiseInr(earnedPaise)}
        </Text>
      </View>
      <Text style={{ marginTop: 10, color: "rgba(255,255,255,0.62)", fontFamily: "Poppins_400Regular", fontSize: 11, lineHeight: 16 }}>
        {demo
          ? t("Sample balance for preview only.")
          : wallet && wallet.program.wallet_max_checkout_percent > 0
            ? t("Use it to pay up to {pct}% of any Poultech plan.").replace("{pct}", String(wallet.program.wallet_max_checkout_percent))
            : t("Wallet money can be used on Poultech plans when the offer is on.")}
      </Text>
    </View>
  );

  const entryRow = (entry: { id: string; amount: number; title: string; date: string; kind: string; pending?: boolean }, last: boolean) => {
    const credit = entry.amount > 0;
    return (
      <View
        key={entry.id}
        style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.line, paddingVertical: 13 }}
      >
        <View
          style={{
            width: 42,
            height: 42,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 14,
            backgroundColor: credit ? (isDark ? "#052E16" : GREEN_SOFT) : isDark ? colors.cardSoft : "#EFF6FF",
          }}
        >
          <Ionicons color={credit ? GREEN_SOLID : "#1D4ED8"} name={ENTRY_ICON[entry.kind] ?? (credit ? "arrow-down-outline" : "arrow-up-outline")} size={19} />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t(entry.title)}</Text>
          <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
            {entry.date}
            {entry.pending ? ` · ${t("Payment in progress")}` : ""}
          </Text>
        </View>
        <Text style={{ color: credit ? GREEN : colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
          {credit ? "+" : "−"}
          {formatPaiseInr(Math.abs(entry.amount))}
        </Text>
      </View>
    );
  };

  const header = <ModuleHeader title="Wallet" subtitle="Your wallet and Refer & Earn rewards in one place." tone="navy" />;

  if (isDemo) {
    return (
      <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 28 }}>
          <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center", gap: 16 }}>
            {header}
            <StatusBanner message={t("Demo wallet · sample balances and transactions; no real funds")} variant="info" />
            {balanceCard(DEMO_WALLET.balance * 100, 0, DEMO_WALLET.referralBalance * 100, true)}
            <View style={{ ...card, paddingVertical: 6 }}>
              {DEMO_WALLET.transactions.map((tx, i) =>
                entryRow(
                  { id: `${tx.title}-${tx.date}`, amount: tx.amount * 100, title: tx.title, date: tx.date, kind: tx.type === "credit" ? "referral_reward" : "admin_debit" },
                  i === DEMO_WALLET.transactions.length - 1,
                ),
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const program = wallet?.program;
  const referral = wallet?.referral;

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 28 }}
        refreshControl={
          Platform.OS === "web" ? undefined : (
            <RefreshControl refreshing={summary.isRefetching} onRefresh={() => void summary.refetch()} />
          )
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center", gap: 16 }}>
          {header}

          {summary.isLoading ? (
            <View style={{ ...card, alignItems: "center", paddingVertical: 40 }}>
              <ActivityIndicator color={GREEN_SOLID} />
              <Text style={{ marginTop: 10, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Loading your wallet…")}</Text>
            </View>
          ) : null}

          {summary.isError && !wallet ? (
            <View style={{ ...card, alignItems: "center", paddingVertical: 32 }}>
              <Ionicons color="#B91C1C" name="cloud-offline-outline" size={28} />
              <Text style={{ marginTop: 10, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{t("Could not load your wallet")}</Text>
              <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, textAlign: "center" }}>
                {formatApiUserMessage(summary.error, t, { fallback: t("Check your internet and try again.") })}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void summary.refetch()}
                style={{ marginTop: 14, minHeight: 44, borderRadius: 999, backgroundColor: GREEN_SOLID, paddingHorizontal: 20, justifyContent: "center" }}
              >
                <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Try again")}</Text>
              </Pressable>
            </View>
          ) : null}

          {notice ? <StatusBanner message={notice.text} onDismiss={() => setNotice(null)} variant={notice.variant} /> : null}

          {wallet && referral && program ? (
            <>
              <View style={{ flexDirection: wide ? "row" : "column", gap: 16 }}>
                {balanceCard(wallet.balance_paise, wallet.held_paise, wallet.lifetime_earned_paise, false)}

                <View style={{ ...card, flex: wide ? 1 : undefined }}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: isDark ? "#052E16" : GREEN_SOFT }}>
                      <Ionicons color={GREEN_SOLID} name="gift-outline" size={20} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Refer & Earn")}</Text>
                      <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                        {program.enabled
                          ? t("Invite farmers. Earn {amount} when they buy their first plan.").replace("{amount}", formatPaiseInr(program.referrer_reward_paise))
                          : t("Refer & Earn is paused right now. Your code still works when it restarts.")}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      marginTop: 16,
                      flexDirection: "row",
                      alignItems: "center",
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: GREEN_SOLID,
                      borderRadius: 14,
                      backgroundColor: isDark ? "#052E16" : GREEN_SOFT,
                      paddingHorizontal: 14,
                      minHeight: 54,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>{t("Your referral code")}</Text>
                      <Text selectable style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 20, letterSpacing: 2 }}>
                        {referral.code}
                      </Text>
                    </View>
                    {Platform.OS === "web" ? (
                      <Pressable
                        accessibilityLabel={t("Copy code")}
                        accessibilityRole="button"
                        className="cursor-pointer"
                        onPress={() => void copyCode()}
                        style={{ minHeight: 38, flexDirection: "row", alignItems: "center", borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 12 }}
                      >
                        <Ionicons color={colors.ink} name="copy-outline" size={15} />
                        <Text style={{ marginLeft: 6, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Copy")}</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    className="cursor-pointer hover:bg-green-700"
                    onPress={() => void shareCode()}
                    style={{ marginTop: 12, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: GREEN_SOLID }}
                  >
                    <Ionicons color="#FFFFFF" name="share-social-outline" size={17} />
                    <Text style={{ marginLeft: 8, color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Invite friends")}</Text>
                  </Pressable>

                  <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
                    {[
                      { label: t("Invited"), value: String(referral.invited_count) },
                      { label: t("Rewarded"), value: String(referral.rewarded_count) },
                      { label: t("Waiting"), value: String(referral.pending_count) },
                    ].map((s) => (
                      <View key={s.label} style={{ flex: 1, borderRadius: 14, backgroundColor: colors.cardSoft, paddingVertical: 10, alignItems: "center" }}>
                        <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 16 }}>{s.value}</Text>
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>{s.label}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>

              {program.enabled ? (
                <View style={card}>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("How it works")}</Text>
                  <View style={{ marginTop: 12, flexDirection: wide ? "row" : "column", gap: 12 }}>
                    {[
                      { icon: "share-social-outline" as const, text: t("Share your code with a farmer friend.") },
                      {
                        icon: "person-add-outline" as const,
                        text: t("They add it in Wallet within {days} days of signing up.").replace("{days}", String(program.apply_window_days)),
                      },
                      {
                        icon: "gift-outline" as const,
                        text:
                          program.referee_reward_paise > 0
                            ? t("When they buy their first plan, you get {you} and they get {them}.")
                                .replace("{you}", formatPaiseInr(program.referrer_reward_paise))
                                .replace("{them}", formatPaiseInr(program.referee_reward_paise))
                            : t("When they buy their first plan, you get {you}.").replace("{you}", formatPaiseInr(program.referrer_reward_paise)),
                      },
                    ].map((step, i) => (
                      <View key={step.icon} style={{ flex: wide ? 1 : undefined, flexDirection: "row", alignItems: "flex-start" }}>
                        <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: "#EFF6FF" }}>
                          <Text style={{ color: "#1D4ED8", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{i + 1}</Text>
                        </View>
                        <Text style={{ flex: 1, marginLeft: 10, color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 12, lineHeight: 18 }}>{step.text}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {referral.can_apply_code ? (
                <View style={card}>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Have a friend's referral code?")}</Text>
                  <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {referral.apply_code_until
                      ? t("Add it before {date} and before your first plan purchase.").replace("{date}", formatDate(referral.apply_code_until, language))
                      : t("Add it before your first plan purchase.")}
                  </Text>
                  <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }}>
                    <TextInput
                      accessibilityLabel={t("Referral code")}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={12}
                      onChangeText={(v) => setCodeInput(normalizeReferralCode(v))}
                      onSubmitEditing={submitCode}
                      placeholder="ABCD2345"
                      placeholderTextColor={colors.muted}
                      style={{
                        flex: 1,
                        minHeight: 50,
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 14,
                        backgroundColor: colors.cardSoft,
                        paddingHorizontal: 14,
                        color: colors.ink,
                        fontFamily: "Poppins_600SemiBold",
                        fontSize: 15,
                        letterSpacing: 2,
                      }}
                      value={codeInput}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={applyCode.isPending}
                      onPress={submitCode}
                      style={{ minHeight: 50, minWidth: 96, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: GREEN_SOLID, paddingHorizontal: 16, opacity: applyCode.isPending ? 0.7 : 1 }}
                    >
                      {applyCode.isPending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Apply")}</Text>}
                    </Pressable>
                  </View>
                </View>
              ) : referral.referred_by_code ? (
                <View style={{ ...card, flexDirection: "row", alignItems: "center" }}>
                  <Ionicons color={GREEN_SOLID} name="checkmark-circle-outline" size={20} />
                  <Text style={{ flex: 1, marginLeft: 10, color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {t("You joined with code {code}.").replace("{code}", referral.referred_by_code)}
                  </Text>
                </View>
              ) : null}

              <View>
                <Text style={{ marginBottom: 12, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 16 }}>{t("Wallet activity")}</Text>
                {entries.length === 0 ? (
                  <EmptyState
                    icon="receipt-outline"
                    title={t("No wallet activity yet")}
                    description={t("Referral rewards and plan payments from your wallet will show here.")}
                  />
                ) : (
                  <View style={{ ...card, paddingVertical: 4 }}>
                    {entries.map((e, i) =>
                      entryRow(
                        {
                          id: e.id,
                          amount: e.amount_paise,
                          title: e.description,
                          date: formatDate(e.created_at, language),
                          kind: e.kind,
                          pending: e.status === "pending",
                        },
                        i === entries.length - 1 && !hasMore,
                      ),
                    )}
                    {hasMore ? (
                      <Pressable
                        accessibilityRole="button"
                        disabled={older.isFetching}
                        onPress={() => {
                          if (!showMore) setShowMore(true);
                          else void older.fetchNextPage();
                        }}
                        style={{ minHeight: 46, alignItems: "center", justifyContent: "center" }}
                      >
                        {older.isFetching ? (
                          <ActivityIndicator color={GREEN_SOLID} />
                        ) : (
                          <Text style={{ color: GREEN, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Show older activity")}</Text>
                        )}
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
