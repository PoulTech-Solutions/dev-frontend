import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { PaymentGatewaySheet } from "../payments/PaymentGatewaySheet";
import { FormModal } from "../ui/FormModal";
import { PictureSymbol, type PictureName } from "../ui/PictureSymbol";
import { useAppTheme } from "../../hooks/useAppTheme";
import { marketplaceErrorMessage, type MarketplaceCheckoutDto } from "../../services/marketplaceService";
import { useAuthStore } from "../../store/useAuthStore";
import { cartItemCount, cartTotal, useCartStore } from "../../store/useCartStore";
import { computeGstPricing, formatPaiseAsInr, type CheckoutPricing } from "../../utils/checkoutPricing";
import { useLanguage } from "../../utils/i18n";
import { MARKETPLACE_COD_ONLY } from "../../utils/marketplacePayments";

type Props = {
  visible: boolean;
  onClose: () => void;
  defaultPhone?: string;
  /** After pay, jump to My Orders on the marketplace screen. */
  onViewOrders?: () => void;
};

export function CartSheet({ visible, onClose, defaultPhone = "", onViewOrders }: Props) {
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const lines = useCartStore((state) => state.lines);
  const cartSubtotal = useCartStore((state) => state.cartSubtotal);
  const cartTax = useCartStore((state) => state.cartTax);
  const cartTotalAmount = useCartStore((state) => state.cartTotalAmount);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const clearCart = useCartStore((state) => state.clearCart);
  const beginCheckout = useCartStore((state) => state.beginCheckout);
  const completeCheckout = useCartStore((state) => state.completeCheckout);
  const user = useAuthStore((state) => state.user);
  const [phone, setPhone] = useState(defaultPhone);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [placedId, setPlacedId] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState<MarketplaceCheckoutDto | null>(null);

  useEffect(() => {
    if (visible && defaultPhone) setPhone(defaultPhone);
  }, [visible, defaultPhone]);

  const merchandise = cartTotal(lines);
  const count = cartItemCount(lines);
  const pricing = useMemo((): CheckoutPricing => {
    if (checkout) {
      return {
        subtotalPaise: Math.round(checkout.subtotal * 100),
        taxPaise: Math.round(checkout.tax * 100),
        totalPaise: checkout.total_paise,
        gstPercent: 18,
      };
    }
    if (cartTotalAmount > 0 || cartSubtotal > 0) {
      return {
        subtotalPaise: Math.round(cartSubtotal * 100),
        taxPaise: Math.round(cartTax * 100),
        totalPaise: Math.round(cartTotalAmount * 100),
        gstPercent: 18,
      };
    }
    return computeGstPricing(merchandise);
  }, [checkout, cartSubtotal, cartTax, cartTotalAmount, merchandise]);

  const startCheckout = async () => {
    if (!lines.length) return;
    if (phone.trim().length < 10) {
      setMessage(t("Enter a valid 10-digit phone for delivery updates."));
      return;
    }
    setMessage("");
    setBusy(true);
    try {
      const started = await beginCheckout({ phone, deliveryNote: note });
      setCheckout(started);
      setPayOpen(true);
    } catch (error) {
      setMessage(marketplaceErrorMessage(error, t("Could not start checkout.")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <FormModal
        onClose={() => {
          setPlacedId(null);
          setMessage("");
          setCheckout(null);
          onClose();
        }}
        size="large"
        title={placedId ? "Order placed" : "Your cart"}
        visible={visible && !payOpen}
      >
        {placedId ? (
          <View style={{ gap: 12, paddingVertical: 8 }}>
            <View style={{ alignItems: "center", paddingVertical: 12 }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: "#DCFCE7",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons color="#15803D" name="checkmark-circle" size={36} />
              </View>
              <Text style={{ marginTop: 12, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                {t("Order confirmed")}
              </Text>
              <Text
                style={{
                  marginTop: 6,
                  color: colors.muted,
                  fontFamily: "Poppins_400Regular",
                  fontSize: 13,
                  textAlign: "center",
                }}
              >
                {t("Payment done. Your poultry supplies order is placed. The seller will contact you on")} {phone}.
              </Text>
              <Text style={{ marginTop: 8, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                {t("Order id")}: {placedId}
              </Text>
            </View>
            {onViewOrders ? (
              <Pressable
                onPress={() => {
                  setPlacedId(null);
                  onClose();
                  onViewOrders();
                }}
                style={{
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.accent,
                  backgroundColor: "#EFF6FF",
                }}
              >
                <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                  {t("View my orders")}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                setPlacedId(null);
                onClose();
              }}
              style={{
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundColor: colors.accent,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                {t("Continue shopping")}
              </Text>
            </Pressable>
          </View>
        ) : !lines.length ? (
          <View style={{ paddingVertical: 16, gap: 14 }}>
            <View style={{ alignItems: "center", paddingVertical: 12 }}>
              <Ionicons color={colors.muted} name="cart-outline" size={40} />
              <Text style={{ marginTop: 10, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                {t("Cart is empty")}
              </Text>
              <Text
                style={{
                  marginTop: 6,
                  color: colors.muted,
                  fontFamily: "Poppins_400Regular",
                  fontSize: 13,
                  textAlign: "center",
                }}
              >
                {t("Add chicks, feed, or equipment to place an order.")}
              </Text>
            </View>
            {onViewOrders ? (
              <Pressable
                onPress={() => {
                  onClose();
                  onViewOrders();
                }}
                style={{
                  minHeight: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.line,
                }}
              >
                <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                  {t("My orders")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 10 }}>
              {lines.map((line) => (
                <View
                  key={line.productId}
                  style={{
                    flexDirection: "row",
                    gap: 10,
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 14,
                    backgroundColor: colors.cardSoft,
                    padding: 10,
                  }}
                >
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 12,
                      backgroundColor: colors.card,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <PictureSymbol name={line.picture as PictureName} size={40} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 13 }}>
                      {t(line.name)}
                    </Text>
                    <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                      {line.dealerName} · ₹{n(line.price)} {t(line.unit)}
                    </Text>
                    <View
                      style={{
                        marginTop: 8,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          borderRadius: 10,
                          backgroundColor: colors.accent,
                        }}
                      >
                        <Pressable
                          onPress={() => void setQuantity(line.productId, line.quantity - 1)}
                          style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
                        >
                          <Ionicons color="#FFFFFF" name="remove" size={16} />
                        </Pressable>
                        <Text
                          style={{
                            minWidth: 20,
                            textAlign: "center",
                            color: "#FFFFFF",
                            fontFamily: "Poppins_700Bold",
                            fontSize: 12,
                          }}
                        >
                          {n(line.quantity)}
                        </Text>
                        <Pressable
                          onPress={() => void setQuantity(line.productId, line.quantity + 1)}
                          style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
                        >
                          <Ionicons color="#FFFFFF" name="add" size={16} />
                        </Pressable>
                      </View>
                      <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                        ₹{n(line.price * line.quantity)}
                      </Text>
                    </View>
                  </View>
                  <Pressable onPress={() => void removeItem(line.productId)} hitSlop={8} style={{ paddingTop: 2 }}>
                    <Ionicons color="#B91C1C" name="trash-outline" size={18} />
                  </Pressable>
                </View>
              ))}

              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 14,
                  backgroundColor: colors.card,
                  padding: 12,
                  gap: 8,
                }}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontFamily: "Poppins_700Bold",
                    fontSize: 13,
                    textTransform: "uppercase",
                  }}
                >
                  {t("Delivery details")}
                </Text>
                <TextInput
                  keyboardType="phone-pad"
                  onChangeText={setPhone}
                  placeholder={t("Phone number")}
                  placeholderTextColor={colors.muted}
                  style={{
                    minHeight: 44,
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    color: colors.ink,
                    fontFamily: "Poppins_500Medium",
                    backgroundColor: colors.cardSoft,
                  }}
                  value={phone}
                />
                <TextInput
                  onChangeText={setNote}
                  placeholder={t("Delivery note (farm address, landmark)")}
                  placeholderTextColor={colors.muted}
                  style={{
                    minHeight: 44,
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    color: colors.ink,
                    fontFamily: "Poppins_500Medium",
                    backgroundColor: colors.cardSoft,
                  }}
                  value={note}
                />
              </View>

              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 14,
                  backgroundColor: colors.cardSoft,
                  padding: 12,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                    {n(count)} {t("items")} · {t("Subtotal")}
                  </Text>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                    {formatPaiseAsInr(pricing.subtotalPaise)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                    {t("GST")} ({pricing.gstPercent}%)
                  </Text>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                    {formatPaiseAsInr(pricing.taxPaise)}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                    {t("Total payable")}
                  </Text>
                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                    {formatPaiseAsInr(pricing.totalPaise)}
                  </Text>
                </View>
              </View>

              {message ? (
                <Text style={{ color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{message}</Text>
              ) : null}

              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => void clearCart()}
                  style={{
                    minHeight: 48,
                    flex: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.line,
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Clear")}</Text>
                </Pressable>
                <Pressable
                  disabled={busy}
                  onPress={() => void startCheckout()}
                  style={{
                    minHeight: 48,
                    flex: 2,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    backgroundColor: colors.accent,
                    opacity: busy ? 0.7 : 1,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                    {MARKETPLACE_COD_ONLY ? t("Continue to place order") : t("Proceed to pay")}
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        )}
      </FormModal>

      <PaymentGatewaySheet
        codOnly={MARKETPLACE_COD_ONLY}
        pricing={pricing}
        subtitle={`${n(count)} ${t("items")}`}
        title={t("Marketplace order")}
        visible={payOpen}
        live={
          MARKETPLACE_COD_ONLY
            ? null
            : checkout && !checkout.mock_mode && checkout.razorpay_key_id && checkout.razorpay_order_id
              ? {
                  keyId: checkout.razorpay_key_id,
                  orderId: checkout.razorpay_order_id,
                  amountPaise: checkout.total_paise,
                  currency: checkout.currency,
                  description: t("Marketplace order"),
                  prefill: {
                    name: user?.name,
                    email: user?.email,
                    contact: phone.trim() || user?.phone,
                  },
                }
              : null
        }
        onClose={() => {
          setPayOpen(false);
          setCheckout(null);
        }}
        onPaid={async (result) => {
          if (!checkout) throw new Error(t("Checkout session expired. Try again."));
          setBusy(true);
          setMessage(t("Confirming payment…"));
          try {
            const order = await completeCheckout({
              checkout,
              paymentId: result.paymentId,
              paymentMethod: result.method,
              orderId: result.orderId,
              signature: result.signature,
            });
            setMessage("");
            setPlacedId(order.id);
            setCheckout(null);
            setPayOpen(false);
          } catch (error) {
            setMessage(marketplaceErrorMessage(error, t("Could not confirm payment.")));
            throw error;
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
