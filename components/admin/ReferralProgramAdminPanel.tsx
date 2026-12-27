import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Switch, Text, TextInput, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import {
  canAdjustWallets,
  useAdjustAdminWallet,
  useAdminWallet,
  useReferralProgramAdmin,
  useSaveReferralProgram,
  WALLET_USER_ID_RE,
} from "../../hooks/useWallet";
import { formatPaiseInr } from "../../services/platformBillingService";
import { newIdempotencyKey, type ReferralProgram } from "../../services/walletService";
import { useAuthStore } from "../../store/useAuthStore";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";
import { canManageBillingSettings } from "../../utils/permissions";
import { StatusBanner } from "../ui/StatusBanner";

const REGULAR = "Poppins_400Regular";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";
const MAX_REWARD_RUPEES = 5000;
const MAX_ADJUST_RUPEES = 10000;

type Hint = { text: string; variant: "success" | "error" | "info" } | null;

/** Whole rupees in the form, paise on the wire. */
function rupeesToPaise(text: string): number | null {
  const n = Number(text.trim());
  if (!text.trim() || !Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

function wholeNumber(text: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n >= min && n <= max ? n : null;
}

export function ReferralProgramAdminPanel() {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const role = useAuthStore((s) => s.user?.backendRole);
  const permissions = useAuthStore((s) => s.user?.permissions);
  const canSettings = canManageBillingSettings(role, permissions);
  const canAdjust = canAdjustWallets(role, permissions);

  const programQuery = useReferralProgramAdmin(canSettings);
  const saveProgram = useSaveReferralProgram();
  const [enabled, setEnabled] = useState(true);
  const [referrer, setReferrer] = useState("");
  const [referee, setReferee] = useState("");
  const [pct, setPct] = useState("");
  const [days, setDays] = useState("");
  const [programHint, setProgramHint] = useState<Hint>(null);

  useEffect(() => {
    const p = programQuery.data;
    if (!p) return;
    setEnabled(p.enabled);
    setReferrer(String(p.referrer_reward_paise / 100));
    setReferee(String(p.referee_reward_paise / 100));
    setPct(String(p.wallet_max_checkout_percent));
    setDays(String(p.apply_window_days));
  }, [programQuery.data]);

  const [userId, setUserId] = useState("");
  const walletQuery = useAdminWallet(userId);
  const adjust = useAdjustAdminWallet();
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [adjustHint, setAdjustHint] = useState<Hint>(null);

  const field = {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.cardSoft,
    paddingHorizontal: 14,
    fontFamily: REGULAR,
    fontSize: 14,
    color: colors.ink,
  } as const;
  const card = {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    backgroundColor: colors.card,
    padding: 20,
    gap: 10,
  } as const;
  const label = { color: colors.muted, fontFamily: REGULAR, fontSize: 12 } as const;

  const submitProgram = () => {
    const r = rupeesToPaise(referrer);
    const e = rupeesToPaise(referee);
    const p = wholeNumber(pct, 0, 100);
    const d = wholeNumber(days, 1, 365);
    if (r === null || e === null || r < 0 || e < 0 || r > MAX_REWARD_RUPEES * 100 || e > MAX_REWARD_RUPEES * 100) {
      setProgramHint({ text: t("Rewards must be between ₹0 and ₹5,000."), variant: "info" });
      return;
    }
    if (p === null || d === null) {
      setProgramHint({ text: t("Wallet share must be 0–100% and the code window 1–365 days."), variant: "info" });
      return;
    }
    const program: ReferralProgram = {
      enabled,
      referrer_reward_paise: r,
      referee_reward_paise: e,
      wallet_max_checkout_percent: p,
      apply_window_days: d,
    };
    setProgramHint(null);
    saveProgram.mutate(program, {
      onSuccess: () => setProgramHint({ text: t("Refer & Earn settings saved."), variant: "success" }),
      onError: (err) =>
        setProgramHint({ text: formatApiUserMessage(err, t, { fallback: t("Could not save settings.") }), variant: "error" }),
    });
  };

  const submitAdjust = () => {
    const paise = rupeesToPaise(amount);
    if (!WALLET_USER_ID_RE.test(userId.trim())) {
      setAdjustHint({ text: t("Paste the user id from the Subscribers tab."), variant: "info" });
      return;
    }
    if (paise === null || paise <= 0 || paise > MAX_ADJUST_RUPEES * 100) {
      setAdjustHint({ text: t("Amount must be between ₹1 and ₹10,000."), variant: "info" });
      return;
    }
    if (reason.trim().length < 5) {
      setAdjustHint({ text: t("Write a short reason (at least 5 letters)."), variant: "info" });
      return;
    }
    setAdjustHint(null);
    adjust.mutate(
      {
        userId: userId.trim(),
        amountPaise: direction === "credit" ? paise : -paise,
        reason: reason.trim(),
        idempotencyKey: newIdempotencyKey(),
      },
      {
        onSuccess: (view) => {
          setAmount("");
          setReason("");
          setAdjustHint({
            text: t("Wallet updated. New balance {amount}.").replace("{amount}", formatPaiseInr(view.balance_paise)),
            variant: "success",
          });
        },
        onError: (err) =>
          setAdjustHint({ text: formatApiUserMessage(err, t, { fallback: t("Could not update the wallet.") }), variant: "error" }),
      },
    );
  };

  const button = (text: string, onPress: () => void, busy: boolean) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={{ alignSelf: "flex-start", minHeight: 46, justifyContent: "center", borderRadius: 999, backgroundColor: "#16A34A", paddingHorizontal: 20, opacity: busy ? 0.7 : 1 }}
    >
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 13 }}>{text}</Text>}
    </Pressable>
  );

  return (
    <View style={{ gap: 12 }}>
      {canSettings ? (
        <View style={card}>
          <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 15 }}>{t("Refer & Earn rules")}</Text>
          {programQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          {programQuery.isError ? (
            <StatusBanner message={formatApiUserMessage(programQuery.error, t, { fallback: t("Could not load settings.") })} />
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Programme is on")}</Text>
            <Switch onValueChange={setEnabled} value={enabled} />
          </View>
          <Text style={label}>{t("Reward to the person who invites (₹)")}</Text>
          <TextInput inputMode="decimal" keyboardType="decimal-pad" onChangeText={setReferrer} style={field} value={referrer} />
          <Text style={label}>{t("Welcome reward to the new farmer (₹)")}</Text>
          <TextInput inputMode="decimal" keyboardType="decimal-pad" onChangeText={setReferee} style={field} value={referee} />
          <Text style={label}>{t("Wallet can pay up to (% of a plan, 0 = rewards only)")}</Text>
          <TextInput inputMode="numeric" keyboardType="number-pad" maxLength={3} onChangeText={setPct} style={field} value={pct} />
          <Text style={label}>{t("Days after signup to add a friend's code")}</Text>
          <TextInput inputMode="numeric" keyboardType="number-pad" maxLength={3} onChangeText={setDays} style={field} value={days} />
          <Text style={{ ...label, fontSize: 11 }}>
            {t("Rewards are paid once, when the new farmer's first plan payment succeeds, and taken back if that payment is fully refunded.")}
          </Text>
          {button(t("Save rules"), submitProgram, saveProgram.isPending)}
          {programHint ? <StatusBanner message={programHint.text} onDismiss={() => setProgramHint(null)} variant={programHint.variant} /> : null}
        </View>
      ) : null}

      <View style={card}>
        <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 15 }}>{t("Farmer wallet")}</Text>
        <Text style={label}>{t("Paste the user id from the Subscribers tab to see a wallet.")}</Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(v) => setUserId(v.trim())}
          placeholder={t("User id")}
          placeholderTextColor={colors.muted}
          style={field}
          value={userId}
        />
        {walletQuery.isFetching ? <ActivityIndicator color={colors.ink} /> : null}
        {walletQuery.isError ? (
          <StatusBanner message={formatApiUserMessage(walletQuery.error, t, { fallback: t("Could not load this wallet.") })} />
        ) : null}
        {walletQuery.data ? (
          <View style={{ borderRadius: 14, backgroundColor: colors.cardSoft, padding: 14, gap: 4 }}>
            <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>{walletQuery.data.email ?? walletQuery.data.user_id}</Text>
            <Text style={label}>
              {t("Balance")}: {formatPaiseInr(walletQuery.data.balance_paise)}
              {walletQuery.data.held_paise > 0 ? ` · ${t("Reserved")}: ${formatPaiseInr(walletQuery.data.held_paise)}` : ""}
              {walletQuery.data.referral_code ? ` · ${t("Code")}: ${walletQuery.data.referral_code}` : ""}
            </Text>
            {walletQuery.data.entries.slice(0, 8).map((e) => (
              <Text key={e.id} style={{ ...label, fontSize: 11 }}>
                {new Date(e.created_at).toLocaleDateString("en-IN")} · {e.description} · {e.amount_paise > 0 ? "+" : "−"}
                {formatPaiseInr(Math.abs(e.amount_paise))}
              </Text>
            ))}
          </View>
        ) : null}

        {canAdjust && walletQuery.data ? (
          <>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              {(["credit", "debit"] as const).map((d) => (
                <Pressable
                  key={d}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: direction === d }}
                  onPress={() => setDirection(d)}
                  style={{
                    minHeight: 38,
                    justifyContent: "center",
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: direction === d ? "#16A34A" : colors.line,
                    backgroundColor: direction === d ? "#F0FDF4" : colors.card,
                    paddingHorizontal: 16,
                  }}
                >
                  <Text style={{ color: direction === d ? "#15803D" : colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                    {d === "credit" ? t("Add money") : t("Take money back")}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              inputMode="decimal"
              keyboardType="decimal-pad"
              onChangeText={setAmount}
              placeholder={t("Amount (₹)")}
              placeholderTextColor={colors.muted}
              style={field}
              value={amount}
            />
            <TextInput
              maxLength={500}
              onChangeText={setReason}
              placeholder={t("Reason (shown in audit log)")}
              placeholderTextColor={colors.muted}
              style={field}
              value={reason}
            />
            {button(direction === "credit" ? t("Add to wallet") : t("Deduct from wallet"), submitAdjust, adjust.isPending)}
          </>
        ) : null}
        {adjustHint ? <StatusBanner message={adjustHint.text} onDismiss={() => setAdjustHint(null)} variant={adjustHint.variant} /> : null}
      </View>
    </View>
  );
}
