import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  formatPaiseInr,
  planPeriodLabel,
  recordBillingLead,
  startBillingCheckout,
  verifyBillingCheckout,
  type BillingPlan,
  type CheckoutResponse,
} from "../../services/platformBillingService";
import {
  openRazorpayCheckout,
  RazorpayCheckoutError,
} from "../../services/razorpayCheckout";
import { useAuthStore } from "../../store/useAuthStore";
import { useQueryClient } from "@tanstack/react-query";
import { useWalletSummary, walletKeys } from "../../hooks/useWallet";
import { StatusBanner } from "../ui/StatusBanner";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";

type PayMethod = "upi" | "card" | "netbanking";

type PricingBits = {
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  /** Plan price after discount + GST, before the wallet. */
  gross_total_paise: number;
  wallet_paise: number;
  /** What the gateway charges. */
  total_paise: number;
};

function mockPaymentId() {
  return `pay_mock_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`.slice(0, 28);
}

function asPricing(checkout: CheckoutResponse | null, plan: BillingPlan | null): PricingBits {
  const p = checkout?.pricing ?? {};
  const subtotal =
    typeof p.subtotal_paise === "number"
      ? p.subtotal_paise
      : plan?.price_paise ?? checkout?.total_paise ?? 0;
  const discount =
    typeof p.discount_paise === "number"
      ? p.discount_paise
      : subtotal - (plan?.offer_price_paise ?? subtotal);
  const tax = typeof p.tax_paise === "number" ? p.tax_paise : 0;
  const total =
    typeof p.total_paise === "number"
      ? p.total_paise
      : checkout?.total_paise ?? subtotal - discount + tax;
  const wallet = typeof p.wallet_paise === "number" ? p.wallet_paise : 0;
  const gross = typeof p.gross_total_paise === "number" ? p.gross_total_paise : total + wallet;
  return {
    subtotal_paise: subtotal,
    discount_paise: discount,
    tax_paise: tax,
    gross_total_paise: gross,
    wallet_paise: wallet,
    total_paise: total,
  };
}

/** Full-viewport overlay so checkout never scrolls with Profile content (esp. web). */
function CheckoutPortal({ children, visible }: { children: ReactNode; visible: boolean }) {
  if (!visible) return null;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    // Lazy require so native bundles never need react-dom at module load.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createPortal } = require("react-dom") as typeof import("react-dom");
    return createPortal(
      <View
        style={{
          // Web-only portal; React Native types do not list "fixed".
          position: "fixed" as "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 100000,
          elevation: 100000,
        }}
      >
        {children}
      </View>,
      document.body,
    );
  }

  return (
    <Modal animationType="fade" transparent visible={visible}>
      {children}
    </Modal>
  );
}

/**
 * Razorpay Standard Checkout–style sheet for mock/test.
 * Live Checkout.js needs backend live order create + key — until then this is the test gateway.
 */
export function RazorpayCheckoutModal({
  visible,
  plan,
  couponCode,
  onClose,
  onSuccess,
}: {
  visible: boolean;
  plan: BillingPlan | null;
  couponCode?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useLanguage();
  const { width, height } = useWindowDimensions();
  const wide = width >= 720;
  const user = useAuthStore((state) => state.user);
  const [method, setMethod] = useState<PayMethod>("upi");
  const [upiId, setUpiId] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [phase, setPhase] = useState<"ready" | "loading_order" | "paying" | "success" | "error">("ready");
  const [checkout, setCheckout] = useState<CheckoutResponse | null>(null);
  const [error, setError] = useState("");
  const [payWithWallet, setPayWithWallet] = useState(false);
  const queryClient = useQueryClient();
  const walletQuery = useWalletSummary(visible);
  const walletBalance = walletQuery.data?.balance_paise ?? 0;
  const walletPct = walletQuery.data?.program.wallet_max_checkout_percent ?? 0;
  const canUseWallet = walletBalance > 0 && walletPct > 0;
  const isMockCheckout = checkout?.mock_mode !== false;

  useEffect(() => {
    if (!visible) setPayWithWallet(false);
  }, [visible]);

  useEffect(() => {
    if (!visible || !plan) return;
    let cancelled = false;
    setPhase("loading_order");
    setError("");
    setCheckout(null);
    setMethod("upi");
    setUpiId("");
    setCardNumber("");
    setCardExpiry("");
    setCardCvv("");

    void (async () => {
      try {
        await recordBillingLead("started_checkout", plan.id).catch(() => undefined);
        const order = await startBillingCheckout({
          plan_id: plan.id,
          coupon_code: couponCode?.trim() || undefined,
          use_wallet: payWithWallet,
        });
        if (cancelled) return;
        setCheckout(order);
        setPhase("ready");
      } catch (err) {
        if (cancelled) return;
        setError(formatApiUserMessage(err, t, { fallback: t("Could not start checkout. Try again.") }));
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, plan?.id, couponCode, payWithWallet]);

  if (!plan) return null;

  const pricing = asPricing(checkout, plan);
  const amountLabel = formatPaiseInr(pricing.total_paise);
  const gstPct =
    pricing.subtotal_paise - pricing.discount_paise > 0 && pricing.tax_paise > 0
      ? Math.round((pricing.tax_paise * 10000) / (pricing.subtotal_paise - pricing.discount_paise)) / 100
      : 0;

  const payDisabled =
    phase === "loading_order" ||
    phase === "paying" ||
    phase === "success" ||
    !checkout ||
    (isMockCheckout &&
      ((method === "upi" && upiId.trim().length < 3) ||
        (method === "card" &&
          (cardNumber.replace(/\s/g, "").length < 12 ||
            cardExpiry.length < 4 ||
            cardCvv.length < 3))));

  const handlePay = async () => {
    if (!checkout || !plan) return;
    setPhase("paying");
    setError("");
    try {
      if (checkout.mock_mode) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        await verifyBillingCheckout({
          order_id: checkout.order_id,
          razorpay_payment_id: mockPaymentId(),
          razorpay_order_id: checkout.razorpay_order_id,
        });
      } else {
        if (!checkout.razorpay_order_id || !checkout.razorpay_key_id) {
          throw new RazorpayCheckoutError(
            t("Checkout is missing Razorpay order details. Restart payment."),
            "unavailable",
          );
        }
        const paid = await openRazorpayCheckout({
          key: checkout.razorpay_key_id,
          orderId: checkout.razorpay_order_id,
          amountPaise: checkout.total_paise,
          currency: checkout.currency || "INR",
          name: "PoulTech",
          description: `${plan.name} · ${planPeriodLabel(plan.interval)}`,
          prefill: {
            name: user?.name,
            email: user?.email,
            contact: user?.phone,
          },
        });
        await verifyBillingCheckout({
          order_id: checkout.order_id,
          razorpay_payment_id: paid.paymentId,
          razorpay_order_id: paid.orderId,
          razorpay_signature: paid.signature,
        });
      }
      setPhase("success");
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 700);
    } catch (err) {
      if (err instanceof RazorpayCheckoutError && err.code === "cancelled") {
        setPhase("ready");
        setError("");
        return;
      }
      void recordBillingLead("payment_failed", plan.id).catch(() => undefined);
      setError(
        err instanceof RazorpayCheckoutError
          ? err.message
          : formatApiUserMessage(err, t, {
              fallback: t("Payment failed — try again or use another method"),
            }),
      );
      setPhase("error");
    }
  };

  const methods: { id: PayMethod; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: "upi", label: t("UPI"), icon: "phone-portrait-outline" },
    { id: "card", label: t("Card"), icon: "card-outline" },
    { id: "netbanking", label: t("Netbanking"), icon: "business-outline" },
  ];

  const leftPanel = (
    <View
      style={{
        width: wide ? 280 : "100%",
        backgroundColor: "#072654",
        paddingHorizontal: 22,
        paddingTop: 22,
        paddingBottom: 24,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
          {t("Poultech Solution")}
        </Text>
        {!wide ? (
          <Pressable
            accessibilityLabel={t("Close")}
            hitSlop={10}
            onPress={onClose}
            style={{
              width: 32,
              height: 32,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 16,
              backgroundColor: "rgba(255,255,255,0.12)",
            }}
          >
            <Ionicons color="#FFFFFF" name="close" size={18} />
          </Pressable>
        ) : null}
      </View>

      <Text style={{ marginTop: 18, color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 30 }}>
        {amountLabel}
      </Text>
      <Text style={{ marginTop: 4, color: "#8FA3C1", fontFamily: "Poppins_400Regular", fontSize: 13 }}>
        {plan.name} · {t(planPeriodLabel(String(plan.interval)))}
      </Text>

      {/* Explicit breakdown — ₹999 + GST 18% = ₹1,178.82 (not a hidden fee) */}
      <View
        style={{
          marginTop: 18,
          borderTopWidth: 1,
          borderTopColor: "rgba(255,255,255,0.12)",
          paddingTop: 14,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Plan price")}</Text>
          <Text style={{ color: "#E2E8F0", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
            {formatPaiseInr(pricing.subtotal_paise)}
          </Text>
        </View>
        {pricing.discount_paise > 0 ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Discount")}</Text>
            <Text style={{ color: "#86EFAC", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
              −{formatPaiseInr(pricing.discount_paise)}
            </Text>
          </View>
        ) : null}
        {pricing.tax_paise > 0 ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
              {t("GST")}
              {gstPct > 0 ? ` (${gstPct}%)` : ""}
            </Text>
            <Text style={{ color: "#E2E8F0", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
              {formatPaiseInr(pricing.tax_paise)}
            </Text>
          </View>
        ) : null}
        {pricing.wallet_paise > 0 ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Paid from wallet")}</Text>
            <Text style={{ color: "#86EFAC", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
              −{formatPaiseInr(pricing.wallet_paise)}
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
          <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{t("Total payable")}</Text>
          <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{amountLabel}</Text>
        </View>
      </View>

      {canUseWallet || pricing.wallet_paise > 0 ? (
        <Pressable
          accessibilityLabel={t("Use wallet balance")}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: payWithWallet, disabled: phase === "loading_order" || phase === "paying" }}
          disabled={phase === "loading_order" || phase === "paying" || phase === "success"}
          onPress={() => setPayWithWallet((v) => !v)}
          style={{
            marginTop: 16,
            flexDirection: "row",
            alignItems: "center",
            borderWidth: 1,
            borderColor: payWithWallet ? "#22C55E" : "rgba(255,255,255,0.18)",
            borderRadius: 14,
            backgroundColor: payWithWallet ? "rgba(34,197,94,0.14)" : "rgba(255,255,255,0.06)",
            padding: 12,
          }}
        >
          <Ionicons
            color={payWithWallet ? "#86EFAC" : "#A5B4CB"}
            name={payWithWallet ? "checkbox" : "square-outline"}
            size={20}
          />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
              {t("Use wallet balance")}
            </Text>
            <Text style={{ marginTop: 2, color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 11 }}>
              {t("{amount} available · covers up to {pct}% of this plan")
                .replace("{amount}", formatPaiseInr(walletBalance))
                .replace("{pct}", String(walletPct))}
            </Text>
          </View>
          {phase === "loading_order" ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
        </Pressable>
      ) : null}

      {isMockCheckout ? (
        <View
          style={{
            marginTop: 16,
            alignSelf: "flex-start",
            borderRadius: 6,
            backgroundColor: "#F59E0B",
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <Text style={{ color: "#422006", fontFamily: "Poppins_700Bold", fontSize: 10 }}>
            {t("TEST MODE · Simulated Razorpay")}
          </Text>
        </View>
      ) : (
        <Text style={{ marginTop: 16, color: "#A5B4CB", fontFamily: "Poppins_500Medium", fontSize: 11 }}>
          {t("Secured by Razorpay")}
        </Text>
      )}
    </View>
  );

  const rightPanel = (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: "#FFFFFF" }}>
      {wide ? (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            paddingHorizontal: 14,
            paddingTop: 12,
          }}
        >
          <Pressable
            accessibilityLabel={t("Close")}
            hitSlop={10}
            onPress={onClose}
            style={{
              width: 34,
              height: 34,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 17,
              backgroundColor: "#F1F5F9",
            }}
          >
            <Ionicons color="#334155" name="close" size={18} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 22, paddingTop: wide ? 4 : 16 }}
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight: wide ? height * 0.72 : height * 0.5 }}
      >
        {phase === "loading_order" ? (
          <View style={{ paddingVertical: 40, alignItems: "center", gap: 12 }}>
            <ActivityIndicator color="#072654" size="large" />
            <Text style={{ color: "#64748B", fontFamily: "Poppins_500Medium", fontSize: 13 }}>
              {t("Creating payment order…")}
            </Text>
          </View>
        ) : null}

        {phase === "success" ? (
          <View style={{ paddingVertical: 40, alignItems: "center", gap: 10 }}>
            <Ionicons color="#15803D" name="checkmark-circle" size={56} />
            <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 18 }}>
              {t("Payment successful")}
            </Text>
          </View>
        ) : null}

        {phase !== "loading_order" && phase !== "success" && isMockCheckout ? (
          <>
            <Text
              style={{
                marginBottom: 12,
                color: "#64748B",
                fontFamily: "Poppins_600SemiBold",
                fontSize: 11,
                textTransform: "uppercase",
                letterSpacing: 0.5,
              }}
            >
              {t("Payment options")}
            </Text>

            <View style={{ gap: 8, marginBottom: 14 }}>
              {methods.map((item) => {
                const active = method === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className="cursor-pointer"
                    onPress={() => setMethod(item.id)}
                    style={{
                      minHeight: 50,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      borderRadius: 10,
                      borderWidth: 1.5,
                      borderColor: active ? "#2B84EA" : "#E2E8F0",
                      backgroundColor: active ? "#F0F7FF" : "#FFFFFF",
                      paddingHorizontal: 14,
                    }}
                  >
                    <Ionicons color={active ? "#2B84EA" : "#64748B"} name={item.icon} size={20} />
                    <Text style={{ flex: 1, color: "#0F172A", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                      {item.label}
                    </Text>
                    <Ionicons
                      color={active ? "#2B84EA" : "#CBD5E1"}
                      name={active ? "radio-button-on" : "radio-button-off"}
                      size={20}
                    />
                  </Pressable>
                );
              })}
            </View>

            {method === "upi" ? (
              <View style={{ marginBottom: 14 }}>
                <Text style={{ marginBottom: 6, color: "#475569", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                  {t("UPI ID")}
                </Text>
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={setUpiId}
                  placeholder="name@upi"
                  placeholderTextColor="#94A3B8"
                  style={{
                    minHeight: 46,
                    borderWidth: 1,
                    borderColor: "#E2E8F0",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    color: "#0F172A",
                    fontFamily: "Poppins_500Medium",
                    backgroundColor: "#FFFFFF",
                  }}
                  value={upiId}
                />
              </View>
            ) : null}

            {method === "card" ? (
              <View style={{ marginBottom: 14, gap: 10 }}>
                <View>
                  <Text style={{ marginBottom: 6, color: "#475569", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                    {t("Card number")}
                  </Text>
                  <TextInput
                    keyboardType="number-pad"
                    onChangeText={setCardNumber}
                    placeholder="4111 1111 1111 1111"
                    placeholderTextColor="#94A3B8"
                    style={{
                      minHeight: 46,
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      color: "#0F172A",
                      fontFamily: "Poppins_500Medium",
                    }}
                    value={cardNumber}
                  />
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ marginBottom: 6, color: "#475569", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                      {t("Expiry")}
                    </Text>
                    <TextInput
                      onChangeText={setCardExpiry}
                      placeholder="MM/YY"
                      placeholderTextColor="#94A3B8"
                      style={{
                        minHeight: 46,
                        borderWidth: 1,
                        borderColor: "#E2E8F0",
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        color: "#0F172A",
                        fontFamily: "Poppins_500Medium",
                      }}
                      value={cardExpiry}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ marginBottom: 6, color: "#475569", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                      {t("CVV")}
                    </Text>
                    <TextInput
                      keyboardType="number-pad"
                      onChangeText={setCardCvv}
                      placeholder="123"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry
                      style={{
                        minHeight: 46,
                        borderWidth: 1,
                        borderColor: "#E2E8F0",
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        color: "#0F172A",
                        fontFamily: "Poppins_500Medium",
                      }}
                      value={cardCvv}
                    />
                  </View>
                </View>
              </View>
            ) : null}

            {method === "netbanking" ? (
              <Text
                style={{
                  marginBottom: 14,
                  color: "#64748B",
                  fontFamily: "Poppins_400Regular",
                  fontSize: 12,
                  lineHeight: 18,
                }}
              >
                {t("In test mode, netbanking completes with a simulated bank approval — no real bank login.")}
              </Text>
            ) : null}
          </>
        ) : null}

        {phase !== "loading_order" && phase !== "success" ? (
          <>
            {!isMockCheckout ? (
              <Text
                style={{
                  marginBottom: 14,
                  color: "#64748B",
                  fontFamily: "Poppins_400Regular",
                  fontSize: 13,
                  lineHeight: 20,
                }}
              >
                {t("You will complete payment in the Razorpay checkout window.")}
              </Text>
            ) : null}

            {error ? (
              <StatusBanner
                message={error}
                onDismiss={() => setError("")}
                style={{ marginBottom: 12 }}
                variant="error"
              />
            ) : null}

            <Pressable
              accessibilityLabel={`${t("Pay")} ${amountLabel}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: payDisabled, busy: phase === "paying" }}
              className="cursor-pointer"
              disabled={payDisabled}
              onPress={() => void handlePay()}
              style={{
                minHeight: 50,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 10,
                backgroundColor: payDisabled ? "#94A3B8" : "#2B84EA",
              }}
            >
              {phase === "paying" ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 15 }}>
                  {isMockCheckout ? `${t("Pay")} ${amountLabel}` : `${t("Pay with Razorpay")} · ${amountLabel}`}
                </Text>
              )}
            </Pressable>

            <Text
              style={{
                marginTop: 12,
                textAlign: "center",
                color: "#94A3B8",
                fontFamily: "Poppins_400Regular",
                fontSize: 11,
                lineHeight: 16,
              }}
            >
              {isMockCheckout
                ? pricing.tax_paise > 0
                  ? `${t("Plan price")} ${formatPaiseInr(pricing.subtotal_paise - pricing.discount_paise)} + ${t("GST")}${
                      gstPct > 0 ? ` ${gstPct}%` : ""
                    }${pricing.wallet_paise > 0 ? ` − ${t("Wallet")} ${formatPaiseInr(pricing.wallet_paise)}` : ""} = ${t(
                      "Total payable",
                    )} ${amountLabel}. ${t("No real money is charged in test mode.")}`
                  : t("No real money is charged in test mode.")
                : t("Payment is processed securely by Razorpay.")}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );

  return (
    <CheckoutPortal visible={visible}>
      <View
        style={{
          flex: 1,
          width: "100%",
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          backgroundColor: "rgba(15, 23, 42, 0.62)",
        }}
      >
        <Pressable
          accessibilityLabel={t("Close")}
          onPress={onClose}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View
          style={{
            width: "100%",
            maxWidth: wide ? 760 : 440,
            maxHeight: height * 0.9,
            flexDirection: wide ? "row" : "column",
            borderRadius: 12,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            boxShadow: Platform.OS === "web" ? "0 24px 64px rgba(15,23,42,0.35)" : undefined,
            elevation: 24,
          }}
        >
          {leftPanel}
          {rightPanel}
        </View>
      </View>
    </CheckoutPortal>
  );
}
