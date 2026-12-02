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
  openRazorpayCheckout,
  RazorpayCheckoutError,
  type RazorpayPrefill,
} from "../../services/razorpayCheckout";
import { StatusBanner } from "../ui/StatusBanner";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { formatPaiseAsInr, type CheckoutPricing } from "../../utils/checkoutPricing";
import { useLanguage } from "../../utils/i18n";

type PayMethod = "upi" | "card" | "netbanking";

function CheckoutPortal({ children, visible }: { children: ReactNode; visible: boolean }) {
  if (!visible) return null;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createPortal } = require("react-dom") as typeof import("react-dom");
    return createPortal(
      <View
        // @ts-expect-error RN web accepts fixed
        style={{
          position: "fixed",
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

export type PaymentGatewayResult = {
  paymentId: string;
  method: PayMethod;
  orderId?: string;
  signature?: string;
};

export type LiveRazorpayCheckout = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency?: string;
  description?: string;
  prefill?: RazorpayPrefill;
};

/**
 * Razorpay checkout sheet: mock UPI/card UI when `live` is omitted;
 * real Checkout.js / native SDK when `live` is set.
 */
export function PaymentGatewaySheet({
  visible,
  title,
  subtitle,
  pricing,
  live,
  onClose,
  onPaid,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  pricing: CheckoutPricing | null;
  live?: LiveRazorpayCheckout | null;
  onClose: () => void;
  onPaid: (result: PaymentGatewayResult) => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const { width, height } = useWindowDimensions();
  const wide = width >= 720;
  const isLive = Boolean(live?.keyId && live?.orderId);
  const [method, setMethod] = useState<PayMethod>("upi");
  const [upiId, setUpiId] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [phase, setPhase] = useState<"ready" | "paying" | "success" | "error">("ready");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setMethod("upi");
    setUpiId("");
    setCardNumber("");
    setCardExpiry("");
    setCardCvv("");
    setPhase("ready");
    setError("");
  }, [visible]);

  if (!pricing) return null;

  const amountLabel = formatPaiseAsInr(pricing.totalPaise);
  const payDisabled =
    phase === "paying" ||
    phase === "success" ||
    (!isLive &&
      ((method === "upi" && upiId.trim().length < 3) ||
        (method === "card" &&
          (cardNumber.replace(/\s/g, "").length < 12 ||
            cardExpiry.length < 4 ||
            cardCvv.length < 3))));

  const handlePay = async () => {
    setPhase("paying");
    setError("");
    try {
      if (isLive && live) {
        const paid = await openRazorpayCheckout({
          key: live.keyId,
          orderId: live.orderId,
          amountPaise: live.amountPaise,
          currency: live.currency ?? "INR",
          name: "PoulTech",
          description: live.description ?? title,
          prefill: live.prefill,
        });
        setPhase("success");
        await onPaid({
          paymentId: paid.paymentId,
          orderId: paid.orderId,
          signature: paid.signature,
          method,
        });
        setTimeout(() => onClose(), 500);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 900));
      const paymentId = `pay_mock_mkt_${Date.now().toString(36)}`.slice(0, 28);
      setPhase("success");
      await onPaid({ paymentId, method });
      setTimeout(() => onClose(), 500);
    } catch (err) {
      if (err instanceof RazorpayCheckoutError && err.code === "cancelled") {
        setPhase("ready");
        setError("");
        return;
      }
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
            elevation: 24,
          }}
        >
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
                {t("Poultech Solutions")}
              </Text>
              {!wide ? (
                <Pressable
                  accessibilityLabel={t("Close")}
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
              {title}
            </Text>
            {subtitle ? (
              <Text style={{ marginTop: 2, color: "#8FA3C1", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {subtitle}
              </Text>
            ) : null}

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
                <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("Subtotal")}</Text>
                <Text style={{ color: "#E2E8F0", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                  {formatPaiseAsInr(pricing.subtotalPaise)}
                </Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: "#A5B4CB", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {t("GST")} ({pricing.gstPercent}%)
                </Text>
                <Text style={{ color: "#E2E8F0", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                  {formatPaiseAsInr(pricing.taxPaise)}
                </Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{t("Total payable")}</Text>
                <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{amountLabel}</Text>
              </View>
            </View>

            {isLive ? (
              <Text style={{ marginTop: 16, color: "#A5B4CB", fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                {t("Secured by Razorpay")}
              </Text>
            ) : (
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
            )}
          </View>

          <View style={{ flex: 1, minWidth: 0, backgroundColor: "#FFFFFF" }}>
            {wide ? (
              <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 14, paddingTop: 12 }}>
                <Pressable
                  accessibilityLabel={t("Close")}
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
              {phase === "success" ? (
                <View style={{ paddingVertical: 40, alignItems: "center", gap: 10 }}>
                  <Ionicons color="#15803D" name="checkmark-circle" size={56} />
                  <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                    {t("Payment successful")}
                  </Text>
                </View>
              ) : (
                <>
                  {!isLive ? (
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
                            }}
                            value={upiId}
                          />
                        </View>
                      ) : null}

                      {method === "card" ? (
                        <View style={{ marginBottom: 14, gap: 10 }}>
                          <TextInput
                            keyboardType="number-pad"
                            onChangeText={setCardNumber}
                            placeholder={t("Card number")}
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
                          <View style={{ flexDirection: "row", gap: 10 }}>
                            <TextInput
                              onChangeText={setCardExpiry}
                              placeholder={t("Expiry")}
                              placeholderTextColor="#94A3B8"
                              style={{
                                flex: 1,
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
                            <TextInput
                              keyboardType="number-pad"
                              onChangeText={setCardCvv}
                              placeholder={t("CVV")}
                              placeholderTextColor="#94A3B8"
                              secureTextEntry
                              style={{
                                flex: 1,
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
                      ) : null}

                      {method === "netbanking" ? (
                        <Text style={{ marginBottom: 14, color: "#64748B", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                          {t("In test mode, netbanking completes with a simulated bank approval — no real bank login.")}
                        </Text>
                      ) : null}
                    </>
                  ) : (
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
                  )}

                  {error ? (
                    <StatusBanner
                      message={error}
                      onDismiss={() => setError("")}
                      style={{ marginBottom: 12 }}
                      variant="error"
                    />
                  ) : null}

                  <Pressable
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
                        {isLive ? `${t("Pay with Razorpay")} · ${amountLabel}` : `${t("Pay")} ${amountLabel}`}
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
                    }}
                  >
                    {t("No real money is charged in test mode.")}
                  </Text>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </View>
    </CheckoutPortal>
  );
}
