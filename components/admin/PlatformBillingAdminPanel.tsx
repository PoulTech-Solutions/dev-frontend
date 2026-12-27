import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  useAdminBillingPlans,
  useAdminBillingSetting,
  useAdminLeads,
  useAdminPayments,
  useAdminRefundRequests,
  useAdminSubscribers,
  useApproveAdminRefund,
  useAssignCheckoutDiscount,
  useCreateAdminCoupon,
  useCreateAdminRefund,
  useCreateBillingPlan,
  useExecuteAdminRefund,
  usePatchAdminBillingSetting,
  useRejectAdminRefund,
  useUpdateBillingPlan,
} from "../../hooks/usePlatformBilling";
import { useAppTheme } from "../../hooks/useAppTheme";
import { farmLimitLabel, formatPaiseInr, planPeriodLabel, type BillingPlan } from "../../services/platformBillingService";
import { StatusBanner } from "../ui/StatusBanner";
import { ReferralProgramAdminPanel } from "./ReferralProgramAdminPanel";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";

function hintVariant(text: string): "error" | "success" | "info" {
  if (/created|updated|saved|assigned|approved|requested|successful/i.test(text)) return "success";
  if (/^Enter |Invalid /i.test(text)) return "info";
  return "error";
}
import {
  canApproveBillingRefund,
  canAssignBillingDiscount,
  canManageBillingCoupons,
  canManageBillingPlans,
  canManageBillingSettings,
  canReadBillingLeads,
  canRequestBillingRefund,
} from "../../utils/permissions";
import { useAuthStore } from "../../store/useAuthStore";

const REGULAR = "Poppins_400Regular";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

type Tab =
  | "subscribers"
  | "plans"
  | "payments"
  | "leads"
  | "coupons"
  | "discounts"
  | "refunds"
  | "referral"
  | "settings";

const SETTINGS_KEY = "platform";

export function PlatformBillingAdminPanel() {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const user = useAuthStore((s) => s.user);
  const role = user?.backendRole;
  const permissions = user?.permissions;

  const canEditPlans = canManageBillingPlans(role, permissions);
  const canCoupons = canManageBillingCoupons(role, permissions);
  const canDiscount = canAssignBillingDiscount(role, permissions);
  const canRequestRefund = canRequestBillingRefund(role, permissions);
  const canApproveRefund = canApproveBillingRefund(role, permissions);
  const canSettings = canManageBillingSettings(role, permissions);
  const canLeads = canReadBillingLeads(role, permissions);

  const [tab, setTab] = useState<Tab>("subscribers");
  const plansQuery = useAdminBillingPlans(canEditPlans && tab === "plans");
  const subsQuery = useAdminSubscribers(tab === "subscribers");
  const paymentsQuery = useAdminPayments(tab === "payments");
  const leadsQuery = useAdminLeads(canLeads && tab === "leads");
  const refundsQuery = useAdminRefundRequests(canRequestRefund && tab === "refunds");
  const settingsQuery = useAdminBillingSetting(SETTINGS_KEY, canSettings && tab === "settings");

  const createPlan = useCreateBillingPlan();
  const updatePlan = useUpdateBillingPlan();
  const createCoupon = useCreateAdminCoupon();
  const assignDiscount = useAssignCheckoutDiscount();
  const createRefund = useCreateAdminRefund();
  const approveRefund = useApproveAdminRefund();
  const rejectRefund = useRejectAdminRefund();
  const executeRefund = useExecuteAdminRefund();
  const patchSetting = usePatchAdminBillingSetting();

  const [code, setCode] = useState("basic");
  const [name, setName] = useState("Basic");
  const [priceInr, setPriceInr] = useState("999");
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [farms, setFarms] = useState("1");
  const [offer, setOffer] = useState("");
  const [hint, setHint] = useState("");

  const [editPlan, setEditPlan] = useState<BillingPlan | null>(null);
  const [editName, setEditName] = useState("");
  const [editPriceInr, setEditPriceInr] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editFarms, setEditFarms] = useState("");
  const [editOffer, setEditOffer] = useState("");
  const [editHint, setEditHint] = useState("");

  const [couponCode, setCouponCode] = useState("");
  const [couponPercent, setCouponPercent] = useState("10");
  const [couponHint, setCouponHint] = useState("");

  const [discountUserId, setDiscountUserId] = useState("");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [discountReason, setDiscountReason] = useState("");
  const [discountHint, setDiscountHint] = useState("");

  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [refundAmountInr, setRefundAmountInr] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [executorId, setExecutorId] = useState(user?.id ?? "");
  const [refundHint, setRefundHint] = useState("");

  const [settingsJson, setSettingsJson] = useState("{}");
  const [settingsHint, setSettingsHint] = useState("");

  useEffect(() => {
    if (settingsQuery.data?.value) {
      setSettingsJson(JSON.stringify(settingsQuery.data.value, null, 2));
    }
  }, [settingsQuery.data?.value]);

  useEffect(() => {
    if (user?.id && !executorId) setExecutorId(user.id);
  }, [user?.id, executorId]);

  const fieldStyle = {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: REGULAR,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 8,
  } as const;

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: "subscribers", label: t("Subscribers"), show: true },
    { key: "payments", label: t("Payments"), show: true },
    { key: "plans", label: t("Plans"), show: canEditPlans },
    { key: "coupons", label: t("Coupons"), show: canCoupons },
    { key: "discounts", label: t("Discounts"), show: canDiscount },
    { key: "refunds", label: t("Refunds"), show: canRequestRefund || canApproveRefund },
    { key: "leads", label: t("Leads"), show: canLeads },
    { key: "referral", label: t("Refer & Earn"), show: canSettings || canDiscount },
    { key: "settings", label: t("Settings"), show: canSettings },
  ];

  const openEditPlan = (plan: BillingPlan) => {
    setEditPlan(plan);
    setEditName(plan.name);
    setEditPriceInr(String(plan.price_paise / 100));
    setEditActive(plan.is_active !== false);
    setEditFarms(plan.farm_limit ? String(plan.farm_limit) : "");
    setEditOffer(plan.discount_percent ? String(plan.discount_percent) : "");
    setEditHint("");
  };

  // Empty farms = unlimited, empty offer = no discount.
  const readLimits = (farmText: string, offerText: string) => {
    const farmLimit = farmText.trim() ? Number(farmText) : null;
    const discount = offerText.trim() ? Number(offerText) : 0;
    const farmsOk = farmLimit === null || (Number.isInteger(farmLimit) && farmLimit >= 1 && farmLimit <= 100);
    const offerOk = Number.isInteger(discount) && discount >= 0 && discount <= 90;
    return farmsOk && offerOk ? { farm_limit: farmLimit, discount_percent: discount } : null;
  };

  const submitPlan = () => {
    const rupees = Number(priceInr);
    if (!code.trim() || !name.trim() || !Number.isFinite(rupees) || rupees < 0) {
      setHint(t("Enter a valid plan code, name, and price."));
      return;
    }
    const limits = readLimits(farms, offer);
    if (!limits) {
      setHint(t("Enter farms as 1–100 and offer as 0–90."));
      return;
    }
    setHint("");
    createPlan.mutate(
      {
        code: code.trim().toLowerCase(),
        name: name.trim(),
        price_paise: Math.round(rupees * 100),
        interval,
        ...limits,
        description: "Farm Mitra access",
      },
      {
        onSuccess: () => setHint(t("Plan created.")),
        onError: (err) => setHint(formatApiUserMessage(err, t, { fallback: t("Could not create plan.") })),
      },
    );
  };

  const saveEditPlan = () => {
    if (!editPlan) return;
    const rupees = Number(editPriceInr);
    if (!editName.trim() || !Number.isFinite(rupees) || rupees < 0) {
      setEditHint(t("Enter a valid plan name and price."));
      return;
    }
    const limits = readLimits(editFarms, editOffer);
    if (!limits) {
      setEditHint(t("Enter farms as 1–100 and offer as 0–90."));
      return;
    }
    setEditHint("");
    updatePlan.mutate(
      {
        planId: editPlan.id,
        body: {
          name: editName.trim(),
          price_paise: Math.round(rupees * 100),
          is_active: editActive,
          ...limits,
        },
      },
      {
        onSuccess: () => {
          setEditHint(t("Plan updated."));
          setEditPlan(null);
        },
        onError: (err) => setEditHint(formatApiUserMessage(err, t, { fallback: t("Could not update plan.") })),
      },
    );
  };

  const submitCoupon = () => {
    const percent = Number(couponPercent);
    if (!couponCode.trim() || !Number.isFinite(percent) || percent < 1 || percent > 100) {
      setCouponHint(t("Enter coupon code and percent off (1–100)."));
      return;
    }
    setCouponHint("");
    createCoupon.mutate(
      { code: couponCode.trim().toUpperCase(), percent_off: Math.round(percent) },
      {
        onSuccess: () => {
          setCouponHint(t("Coupon created."));
          setCouponCode("");
        },
        onError: (err) => setCouponHint(formatApiUserMessage(err, t, { fallback: t("Could not create coupon.") })),
      },
    );
  };

  const submitDiscount = () => {
    const percent = Number(discountPercent);
    if (!discountUserId.trim() || !Number.isFinite(percent) || percent < 1 || percent > 100) {
      setDiscountHint(t("Enter user id and percent off (1–100)."));
      return;
    }
    setDiscountHint("");
    assignDiscount.mutate(
      {
        userId: discountUserId.trim(),
        percent_off: Math.round(percent),
        reason: discountReason.trim() || undefined,
      },
      {
        onSuccess: () => {
          setDiscountHint(t("Checkout discount assigned."));
          setDiscountUserId("");
          setDiscountReason("");
        },
        onError: (err) => setDiscountHint(formatApiUserMessage(err, t, { fallback: t("Could not assign discount.") })),
      },
    );
  };

  const submitRefund = () => {
    const rupees = Number(refundAmountInr);
    if (!refundPaymentId.trim() || !Number.isFinite(rupees) || rupees <= 0 || refundReason.trim().length < 3) {
      setRefundHint(t("Enter payment id, amount, and reason."));
      return;
    }
    setRefundHint("");
    createRefund.mutate(
      {
        payment_id: refundPaymentId.trim(),
        amount_paise: Math.round(rupees * 100),
        reason: refundReason.trim(),
      },
      {
        onSuccess: () => {
          setRefundHint(t("Refund requested."));
          setRefundPaymentId("");
          setRefundAmountInr("");
          setRefundReason("");
        },
        onError: (err) => setRefundHint(formatApiUserMessage(err, t, { fallback: t("Could not request refund.") })),
      },
    );
  };

  const saveSettings = () => {
    try {
      const parsed = JSON.parse(settingsJson) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setSettingsHint(t("Settings must be a JSON object."));
        return;
      }
      setSettingsHint("");
      patchSetting.mutate(
        { key: SETTINGS_KEY, value: parsed },
        {
          onSuccess: () => setSettingsHint(t("Settings saved.")),
          onError: (err) => setSettingsHint(formatApiUserMessage(err, t, { fallback: t("Could not save settings.") })),
        },
      );
    } catch {
      setSettingsHint(t("Invalid JSON."));
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {tabs
          .filter((item) => item.show)
          .map(({ key, label }) => {
            const selected = tab === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setTab(key)}
                style={{
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: selected ? "#15803D" : colors.line,
                  backgroundColor: selected ? "#F0FDF4" : "#FFFFFF",
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                }}
              >
                <Text style={{ color: selected ? "#166534" : colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
      </View>

      <ScrollView
        nestedScrollEnabled
        showsVerticalScrollIndicator
        style={{ maxHeight: 420 }}
        contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
      >
      {tab === "subscribers" ? (
        <View style={{ gap: 8 }}>
          {subsQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          {subsQuery.isError ? (
            <StatusBanner
              message={formatApiUserMessage(subsQuery.error, t, { fallback: t("Could not load subscribers.") })}
              variant="error"
            />
          ) : null}
          {!subsQuery.isLoading && (subsQuery.data?.items.length ?? 0) === 0 ? (
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
              {t("No subscribers yet.")}
            </Text>
          ) : null}
          {subsQuery.data?.items.map((row) => (
            <View
              key={`${row.user_id}-${row.plan_name}-${row.subscribed_at ?? ""}`}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 4,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }} numberOfLines={1}>
                {row.email || row.user_id}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {row.plan_name}
                {row.amount_paise != null ? ` · ${formatPaiseInr(row.amount_paise)}` : ""}
              </Text>
              <Text style={{ color: "#15803D", fontFamily: SEMIBOLD, fontSize: 11 }}>
                {row.status_label || row.status}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }} selectable>
                {row.user_id}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "payments" ? (
        <View style={{ gap: 8 }}>
          {paymentsQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          {paymentsQuery.isError ? (
            <StatusBanner
              message={formatApiUserMessage(paymentsQuery.error, t, { fallback: t("Could not load payments.") })}
              variant="error"
            />
          ) : null}
          {(paymentsQuery.data?.items ?? []).map((row) => (
            <View
              key={row.id}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 4,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }} numberOfLines={1}>
                {row.user_email || row.user_id}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {row.plan_name || t("Payment")} · {formatPaiseInr(row.amount_paise)}
              </Text>
              <Text style={{ color: "#15803D", fontFamily: SEMIBOLD, fontSize: 11 }}>
                {row.status_label || row.status}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }} selectable>
                {row.id}
              </Text>
            </View>
          ))}
          {!paymentsQuery.isLoading && (paymentsQuery.data?.items.length ?? 0) === 0 ? (
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
              {t("No payments yet.")}
            </Text>
          ) : null}
        </View>
      ) : null}

      {tab === "leads" && canLeads ? (
        <View style={{ gap: 8 }}>
          {leadsQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          {(leadsQuery.data?.items ?? []).map((row) => (
            <View
              key={row.id}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 4,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }} numberOfLines={1}>
                {row.email || row.user_id}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {row.event_type}
                {row.plan_name ? ` · ${row.plan_name}` : ""}
              </Text>
              {row.detail_message ? (
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>{row.detail_message}</Text>
              ) : null}
            </View>
          ))}
          {!leadsQuery.isLoading && (leadsQuery.data?.items.length ?? 0) === 0 ? (
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>{t("No leads yet.")}</Text>
          ) : null}
        </View>
      ) : null}

      {tab === "plans" && canEditPlans ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 12,
              backgroundColor: colors.card,
              padding: 12,
            }}
          >
            <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>
              {t("Create plan")}
            </Text>
            <TextInput
              autoCapitalize="none"
              onChangeText={setCode}
              placeholder={t("Code (e.g. basic)")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={code}
            />
            <TextInput
              onChangeText={setName}
              placeholder={t("Name")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={name}
            />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={setPriceInr}
              placeholder={t("Price (INR)")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={priceInr}
            />
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11, marginBottom: 4 }}>{t("Number of farms (empty = unlimited)")}</Text>
            <TextInput
              keyboardType="number-pad"
              onChangeText={setFarms}
              placeholder={t("e.g. 2")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={farms}
            />
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11, marginBottom: 4 }}>{t("Discount offer % (optional)")}</Text>
            <TextInput
              keyboardType="number-pad"
              onChangeText={setOffer}
              placeholder={t("e.g. 10")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={offer}
            />
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
              {(["year", "month"] as const).map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setInterval(item)}
                  style={{
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: interval === item ? "#15803D" : colors.line,
                    backgroundColor: interval === item ? "#F0FDF4" : colors.card,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                    {t(planPeriodLabel(item))}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={submitPlan}
              style={{
                alignSelf: "flex-start",
                borderRadius: 10,
                backgroundColor: "#15803D",
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            >
              {createPlan.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Create plan")}</Text>
              )}
            </Pressable>
            {hint ? (
              <StatusBanner
                message={hint}
                onDismiss={() => setHint("")}
                style={{ marginTop: 8 }}
                variant={hintVariant(hint)}
              />
            ) : null}
          </View>

          {editPlan ? (
            <View
              style={{
                borderWidth: 1,
                borderColor: "#BFDBFE",
                borderRadius: 12,
                backgroundColor: "#EFF6FF",
                padding: 12,
                gap: 4,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 4 }}>
                {t("Edit plan")} · {editPlan.code}
              </Text>
              <TextInput
                onChangeText={setEditName}
                placeholder={t("Name")}
                placeholderTextColor={colors.muted}
                style={fieldStyle}
                value={editName}
              />
              <TextInput
                keyboardType="decimal-pad"
                onChangeText={setEditPriceInr}
                placeholder={t("Price (INR)")}
                placeholderTextColor={colors.muted}
                style={fieldStyle}
                value={editPriceInr}
              />
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11, marginBottom: 4 }}>{t("Number of farms (empty = unlimited)")}</Text>
            <TextInput
              keyboardType="number-pad"
              onChangeText={setEditFarms}
              placeholder={t("e.g. 2")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={editFarms}
            />
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11, marginBottom: 4 }}>{t("Discount offer % (optional)")}</Text>
            <TextInput
              keyboardType="number-pad"
              onChangeText={setEditOffer}
              placeholder={t("e.g. 10")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={editOffer}
            />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: editActive }}
                onPress={() => setEditActive((current) => !current)}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}
              >
                <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                  {editActive ? t("Active") : t("Inactive")}
                </Text>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={saveEditPlan}
                  style={{ borderRadius: 10, backgroundColor: "#1D4ED8", paddingHorizontal: 14, paddingVertical: 10 }}
                >
                  {updatePlan.isPending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Save changes")}</Text>
                  )}
                </Pressable>
                <Pressable
                  onPress={() => setEditPlan(null)}
                  style={{
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: colors.line,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}
                >
                  <Text style={{ color: colors.muted, fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Cancel")}</Text>
                </Pressable>
              </View>
              {editHint ? (
                <StatusBanner
                  message={editHint}
                  onDismiss={() => setEditHint("")}
                  style={{ marginTop: 6 }}
                  variant={hintVariant(editHint)}
                />
              ) : null}
            </View>
          ) : null}

          {plansQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          {plansQuery.data?.map((plan) => (
            <View
              key={plan.id}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 8,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }}>
                {plan.name}{" "}
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>({plan.code})</Text>
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {t(farmLimitLabel(plan.farm_limit))} · {formatPaiseInr(plan.price_paise)}{" "}
                {t(planPeriodLabel(String(plan.interval)))}
                {plan.discount_percent
                  ? ` · ${plan.discount_percent}% ${t("OFF")} → ${formatPaiseInr(plan.offer_price_paise ?? plan.price_paise)}`
                  : ""}
                {plan.is_active === false ? ` · ${t("Inactive")}` : ""}
              </Text>
              <Pressable
                onPress={() => openEditPlan(plan)}
                style={{
                  alignSelf: "flex-start",
                  borderRadius: 8,
                  backgroundColor: "#EFF6FF",
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                }}
              >
                <Text style={{ color: "#1D4ED8", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Edit")}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "coupons" && canCoupons ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 12,
              backgroundColor: colors.card,
              padding: 12,
            }}
          >
            <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>
              {t("Create coupon")}
            </Text>
            <TextInput
              autoCapitalize="characters"
              onChangeText={setCouponCode}
              placeholder={t("Coupon code")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={couponCode}
            />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setCouponPercent}
              placeholder={t("Percent off")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={couponPercent}
            />
            <Pressable
              onPress={submitCoupon}
              style={{
                alignSelf: "flex-start",
                borderRadius: 10,
                backgroundColor: "#15803D",
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            >
              {createCoupon.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Create coupon")}</Text>
              )}
            </Pressable>
            {couponHint ? (
              <StatusBanner
                message={couponHint}
                onDismiss={() => setCouponHint("")}
                style={{ marginTop: 8 }}
                variant={hintVariant(couponHint)}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {tab === "discounts" && canDiscount ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 12,
              backgroundColor: colors.card,
              padding: 12,
            }}
          >
            <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>
              {t("Assign checkout discount")}
            </Text>
            <Text style={{ marginBottom: 8, color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
              {t("Uses POST /billing/admin/users/{user_id}/checkout-discount. Copy user id from Subscribers.")}
            </Text>
            <TextInput
              autoCapitalize="none"
              onChangeText={setDiscountUserId}
              placeholder={t("User id")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={discountUserId}
            />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setDiscountPercent}
              placeholder={t("Percent off")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={discountPercent}
            />
            <TextInput
              onChangeText={setDiscountReason}
              placeholder={t("Reason (optional)")}
              placeholderTextColor={colors.muted}
              style={fieldStyle}
              value={discountReason}
            />
            <Pressable
              onPress={submitDiscount}
              style={{
                alignSelf: "flex-start",
                borderRadius: 10,
                backgroundColor: "#15803D",
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            >
              {assignDiscount.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Assign discount")}</Text>
              )}
            </Pressable>
            {discountHint ? (
              <StatusBanner
                message={discountHint}
                onDismiss={() => setDiscountHint("")}
                style={{ marginTop: 8 }}
                variant={hintVariant(discountHint)}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {tab === "refunds" && (canRequestRefund || canApproveRefund) ? (
        <View style={{ gap: 12 }}>
          {canRequestRefund ? (
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: colors.card,
                padding: 12,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>
                {t("Request refund")}
              </Text>
              <TextInput
                autoCapitalize="none"
                onChangeText={setRefundPaymentId}
                placeholder={t("Payment id")}
                placeholderTextColor={colors.muted}
                style={fieldStyle}
                value={refundPaymentId}
              />
              <TextInput
                keyboardType="decimal-pad"
                onChangeText={setRefundAmountInr}
                placeholder={t("Amount (INR)")}
                placeholderTextColor={colors.muted}
                style={fieldStyle}
                value={refundAmountInr}
              />
              <TextInput
                onChangeText={setRefundReason}
                placeholder={t("Reason")}
                placeholderTextColor={colors.muted}
                style={fieldStyle}
                value={refundReason}
              />
              <Pressable
                onPress={submitRefund}
                style={{
                  alignSelf: "flex-start",
                  borderRadius: 10,
                  backgroundColor: "#15803D",
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                }}
              >
                {createRefund.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Request refund")}</Text>
                )}
              </Pressable>
            </View>
          ) : null}

          {canApproveRefund ? (
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: colors.card,
                padding: 12,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>
                {t("Default executor for approve")}
              </Text>
              <TextInput
                autoCapitalize="none"
                onChangeText={setExecutorId}
                placeholder={t("Assigned executor user id")}
                placeholderTextColor={colors.muted}
                style={fieldStyle}
                value={executorId}
              />
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
                {t("Required by POST .../approve as assigned_executor_id.")}
              </Text>
            </View>
          ) : null}

          {refundHint ? (
            <StatusBanner
              message={refundHint}
              onDismiss={() => setRefundHint("")}
              variant={hintVariant(refundHint)}
            />
          ) : null}

          {refundsQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          {(refundsQuery.data?.items ?? []).map((row) => (
            <View
              key={row.id}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: "#FFFFFF",
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 6,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }}>
                {formatPaiseInr(row.amount_paise)} · {row.status_label || row.status}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>{row.reason}</Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }} selectable>
                {row.id}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {canApproveRefund ? (
                  <Pressable
                    onPress={() => {
                      if (!executorId.trim()) {
                        setRefundHint(t("Enter assigned executor user id before approve."));
                        return;
                      }
                      approveRefund.mutate(
                        {
                          requestId: row.id,
                          assigned_executor_id: executorId.trim(),
                          approval_note: "Approved from admin panel",
                        },
                        {
                          onSuccess: () => setRefundHint(t("Refund approved.")),
                          onError: (err) =>
                            setRefundHint(formatApiUserMessage(err, t, { fallback: t("Could not approve refund.") })),
                        },
                      );
                    }}
                    style={{
                      borderRadius: 8,
                      backgroundColor: "#1D4ED8",
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Approve")}</Text>
                  </Pressable>
                ) : null}
                {canApproveRefund ? (
                  <Pressable
                    onPress={() =>
                      rejectRefund.mutate(
                        { requestId: row.id, reason: "Rejected from admin panel" },
                        {
                          onError: (err) =>
                            setRefundHint(formatApiUserMessage(err, t, { fallback: t("Could not reject refund.") })),
                        },
                      )
                    }
                    style={{
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: "#FECACA",
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ color: "#B91C1C", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Reject")}</Text>
                  </Pressable>
                ) : null}
                {canRequestRefund ? (
                  <Pressable
                    onPress={() =>
                      executeRefund.mutate(row.id, {
                        onError: (err) =>
                          setRefundHint(formatApiUserMessage(err, t, { fallback: t("Could not execute refund.") })),
                        onSuccess: () => setRefundHint(t("Refund executed.")),
                      })
                    }
                    style={{
                      borderRadius: 8,
                      backgroundColor: "#15803D",
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Execute")}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "referral" && (canSettings || canDiscount) ? <ReferralProgramAdminPanel /> : null}

      {tab === "settings" && canSettings ? (
        <View style={{ gap: 12 }}>
          {settingsQuery.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
            {t("Billing platform settings (JSON).")}
          </Text>
          <TextInput
            multiline
            onChangeText={setSettingsJson}
            placeholder="{}"
            placeholderTextColor={colors.muted}
            style={{ ...fieldStyle, minHeight: 140, textAlignVertical: "top" }}
            value={settingsJson}
          />
          <Pressable
            onPress={saveSettings}
            style={{
              alignSelf: "flex-start",
              borderRadius: 10,
              backgroundColor: "#15803D",
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            {patchSetting.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Save settings")}</Text>
            )}
          </Pressable>
          {settingsHint ? (
            <StatusBanner
              message={settingsHint}
              onDismiss={() => setSettingsHint("")}
              variant={hintVariant(settingsHint)}
            />
          ) : null}
        </View>
      ) : null}
      </ScrollView>
    </View>
  );
}
