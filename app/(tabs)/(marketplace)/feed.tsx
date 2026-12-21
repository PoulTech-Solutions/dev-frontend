import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CartSheet } from "../../../components/marketplace/CartSheet";
import { MarketProductCard } from "../../../components/marketplace/MarketProductCard";
import { EmptyState } from "../../../components/ui/EmptyState";
import { FormModal } from "../../../components/ui/FormModal";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { PictureSymbol, type PictureName } from "../../../components/ui/PictureSymbol";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { pageContentWidth, useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useFloatingTabBar } from "../../../hooks/useFloatingTabBar";
import { isMockAuthEnabled } from "../../../hooks/useAuth";
import { useBillingPlans, useMySubscription } from "../../../hooks/usePlatformBilling";
import {
  createSellerProduct,
  listMarketplaceNotifications,
  listMarketplaceProducts,
  listSellerOrders,
  listSellerProducts,
  markMarketplaceNotificationRead,
  marketplaceErrorMessage,
  toMarketProduct,
  updateSellerOrderStatus,
  type MarketplaceCategory,
  type MarketplaceOrderDto,
  type MarketplaceProductDto,
} from "../../../services/marketplaceService";
import { pickImage } from "../../../services/pickImage";
import { useAuthStore } from "../../../store/useAuthStore";
import {
  cartItemCount,
  useCartStore,
  type MarketProduct,
  type PlacedOrder,
} from "../../../store/useCartStore";
import { useSubscriptionStore } from "../../../store/useSubscriptionStore";
import { useLanguage } from "../../../utils/i18n";
import {
  generateMarketplaceOrderInvoicePdf,
  shareMarketplaceOrderInvoice,
} from "../../../utils/marketplaceOrderInvoice";

const CATEGORIES = ["All", "Chicks", "Feed", "Equipment"] as const;
type Category = (typeof CATEGORIES)[number];
const SELL_CATEGORIES: MarketplaceCategory[] = ["Chicks", "Feed", "Equipment"];
const RECEIVED_STATUS_FILTERS = ["All", "cod", "paid", "accepted", "shipped", "delivered"] as const;

export default function MarketplaceFeedScreen() {
  const router = useRouter();
  const { width, bottomTabBar } = useAppLayout();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const { contentInset } = useFloatingTabBar();
  const pageBg = pageToneColor("blue", isDark, colors.page);
  const { t, n } = useLanguage();
  const { mode: requestedMode } = useLocalSearchParams<{ mode?: string }>();
  const demoUser = useAuthStore((state) => state.user);
  const planId = useSubscriptionStore((state) => state.planId);
  const hydratePlan = useSubscriptionStore((state) => state.hydrate);
  const liveSubscription = useMySubscription(!isMockAuthEnabled);
  const livePlans = useBillingPlans(!isMockAuthEnabled);
  const livePlan = livePlans.data?.find((item) => item.id === liveSubscription.data?.plan_id);
  const canSell = isMockAuthEnabled
    ? planId === "advance"
    : Boolean(livePlan && /advance|pro/i.test(livePlan.code));

  const hydrateCart = useCartStore((state) => state.hydrate);
  const refreshOrders = useCartStore((state) => state.refreshOrders);
  const lines = useCartStore((state) => state.lines);
  const orders = useCartStore((state) => state.orders);
  const addItem = useCartStore((state) => state.addItem);
  const setQuantity = useCartStore((state) => state.setQuantity);

  const [catalog, setCatalog] = useState<MarketProduct[]>([]);
  const [listings, setListings] = useState<MarketplaceProductDto[]>([]);
  const [sellerOrders, setSellerOrders] = useState<MarketplaceOrderDto[]>([]);
  const [sellerUnread, setSellerUnread] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [detail, setDetail] = useState<MarketProduct | null>(null);
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productUnit, setProductUnit] = useState("each");
  const [productCategory, setProductCategory] = useState<MarketplaceCategory>("Feed");
  const [productDescription, setProductDescription] = useState("");
  const [productStock, setProductStock] = useState("10");
  const [dealerName, setDealerName] = useState("");
  const [dealerPhone, setDealerPhone] = useState("");
  const [productImage, setProductImage] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"purchase" | "sell" | "orders" | "received">(
    requestedMode === "sell" ? "sell" : requestedMode === "orders" ? "orders" : "purchase",
  );
  const [sellerOrderDetail, setSellerOrderDetail] = useState<MarketplaceOrderDto | null>(null);
  const [buyerOrderDetail, setBuyerOrderDetail] = useState<PlacedOrder | null>(null);
  const [invoiceBusy, setInvoiceBusy] = useState(false);
  const [receivedQuery, setReceivedQuery] = useState("");
  const [receivedStatus, setReceivedStatus] = useState<(typeof RECEIVED_STATUS_FILTERS)[number]>("All");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("All");

  const contentWidth = pageContentWidth(width);
  const isWide = width >= 900;
  const isTablet = width >= 640;
  const columns = isWide ? 4 : isTablet ? 3 : 2;
  const cardWidth = `${100 / columns}%` as const;
  const receivedOrderColumns = isWide ? 3 : isTablet ? 2 : 1;
  const receivedOrderCardWidth =
    receivedOrderColumns === 3 ? "33.333%" : receivedOrderColumns === 2 ? "50%" : "100%";

  const loadCatalogue = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const page = await listMarketplaceProducts({
        category: category === "All" ? undefined : category,
        limit: 100,
        offset: 0,
      });
      setCatalog(page.items.map(toMarketProduct));
      setNote("");
    } catch (error) {
      setCatalog([]);
      setNote(marketplaceErrorMessage(error, "Could not load marketplace products."));
    } finally {
      setCatalogLoading(false);
    }
  }, [category]);

  const loadSellerListings = useCallback(async () => {
    if (!demoUser?.id || !canSell) {
      setListings([]);
      setSellerOrders([]);
      setSellerUnread(0);
      return;
    }
    try {
      const [page, incoming, notes] = await Promise.all([
        listSellerProducts({ limit: 100, offset: 0 }),
        listSellerOrders({ limit: 50, offset: 0 }),
        listMarketplaceNotifications({ limit: 20, offset: 0, unread_only: true }),
      ]);
      setListings(page.items);
      setSellerOrders(incoming.items);
      setSellerUnread(notes.unread_count);
    } catch (error) {
      setListings([]);
      setSellerOrders([]);
      setNote(marketplaceErrorMessage(error, "Could not load your listings."));
    }
  }, [canSell, demoUser?.id]);

  const visibleProducts = useMemo(() => {
    const needle = query.toLowerCase().trim();
    if (!needle) return catalog;
    return catalog.filter((product) => {
      const haystack =
        `${t(product.name)} ${t(product.category)} ${t(product.description)} ${product.dealerName}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [catalog, query, t]);

  const visibleSellerOrders = useMemo(() => {
    let list = sellerOrders;
    if (receivedStatus !== "All") {
      list = list.filter((order) => {
        if (receivedStatus === "accepted") {
          return order.status === "accepted" || order.status === "confirmed";
        }
        return order.status === receivedStatus;
      });
    }
    const needle = receivedQuery.toLowerCase().trim();
    if (!needle) return list;
    return list.filter((order) => {
      const itemNames = order.items.map((item) => item.name).join(" ");
      const haystack =
        `${order.id} ${order.phone} ${order.status} ${order.delivery_note} ${itemNames}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [sellerOrders, receivedStatus, receivedQuery]);

  const qtyById = useMemo(() => {
    const map: Record<string, number> = {};
    lines.forEach((line) => {
      map[line.productId] = line.quantity;
    });
    return map;
  }, [lines]);

  const itemCount = cartItemCount(lines);
  const showFloatingCart = mode === "purchase" && itemCount > 0;

  useEffect(() => {
    setMode(requestedMode === "sell" ? "sell" : requestedMode === "orders" ? "orders" : "purchase");
  }, [requestedMode]);

  useEffect(() => {
    if (!demoUser?.id) return;
    void hydratePlan(demoUser.id);
    void hydrateCart(demoUser.id);
  }, [demoUser?.id, hydratePlan, hydrateCart]);

  const clearSellerUnreadNotifications = useCallback(async () => {
    if (!canSell) return;
    try {
      const notes = await listMarketplaceNotifications({ limit: 50, offset: 0, unread_only: true });
      if (!notes.items.length) {
        setSellerUnread(0);
        return;
      }
      await Promise.all(notes.items.map((item) => markMarketplaceNotificationRead(item.id)));
      setSellerUnread(0);
    } catch {
      // Keep existing unread badge if mark-read fails; list still works.
    }
  }, [canSell]);

  useEffect(() => {
    if (!demoUser?.id) return;
    if (mode === "purchase") void loadCatalogue();
    if (mode === "orders") void refreshOrders();
    if (mode === "sell" && canSell) void loadSellerListings();
    if (mode === "received" && canSell) {
      // Load first, then mark inbox read so "new" does not flash back.
      void (async () => {
        await loadSellerListings();
        await clearSellerUnreadNotifications();
      })();
    }
  }, [
    demoUser?.id,
    mode,
    canSell,
    loadCatalogue,
    loadSellerListings,
    refreshOrders,
    clearSellerUnreadNotifications,
  ]);

  const advanceSellerOrder = async (
    orderId: string,
    status: "accepted" | "shipped" | "delivered",
  ) => {
    try {
      const updated = await updateSellerOrderStatus(orderId, status);
      setSellerOrderDetail((current) => (current?.id === orderId ? updated : current));
      await loadSellerListings();
      await clearSellerUnreadNotifications();
      setNote("");
    } catch (error) {
      setNote(marketplaceErrorMessage(error, "Could not update order status."));
    }
  };

  const statusLabel = (status: string) => (status === "cod" ? t("Cash on delivery") : t(status));

  const isDeliveredStatus = (status: string) =>
    status === "delivered" || status === "completed";

  const sellerStatusActions = (order: MarketplaceOrderDto) => {
    // COD confirms the order for fulfillment; cash is still due — Accept applies to both.
    if (order.status === "paid" || order.status === "cod") {
      return { next: "accepted" as const, label: t("Accept") };
    }
    if (order.status === "accepted" || order.status === "confirmed") {
      return { next: "shipped" as const, label: t("Mark shipped") };
    }
    if (order.status === "shipped") {
      return { next: "delivered" as const, label: t("Mark delivered") };
    }
    return null;
  };

  const shareOrderInvoice = async (input: {
    orderId: string;
    createdAt: string;
    status: string;
    phone: string;
    deliveryNote?: string;
    paymentMethod?: string;
    paymentId?: string;
    subtotal: number;
    tax: number;
    total: number;
    items: { name: string; category: string; unit: string; quantity: number; lineTotal: number }[];
  }) => {
    setInvoiceBusy(true);
    setNote("");
    try {
      const uri = await generateMarketplaceOrderInvoicePdf({
        ...input,
        status: statusLabel(input.status),
      });
      await shareMarketplaceOrderInvoice(uri, t("Share invoice"));
    } catch (error) {
      setNote(error instanceof Error ? error.message : t("Could not share the invoice. Please try again."));
    } finally {
      setInvoiceBusy(false);
    }
  };

  const saveProduct = async () => {
    if (!demoUser?.id) return;
    const price = Number(productPrice);
    const stockQty = Number(productStock);
    if (!productName.trim() || !Number.isFinite(price) || price <= 0) {
      setNote("Enter a product name and price.");
      return;
    }
    if (!productUnit.trim()) {
      setNote("Enter a unit (for example each, per bag).");
      return;
    }
    if (!dealerName.trim() || dealerPhone.trim().length < 10) {
      setNote("Enter dealer name and a valid phone.");
      return;
    }
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      setNote("Enter a valid stock quantity.");
      return;
    }
    try {
      await createSellerProduct({
        name: productName.trim(),
        category: productCategory,
        description: productDescription.trim(),
        price,
        unit: productUnit.trim(),
        picture: "sack",
        image_url: productImage || null,
        stock_qty: stockQty,
        dealer_name: dealerName.trim(),
        dealer_phone: dealerPhone.trim(),
        status: "active",
      });
      setProductName("");
      setProductPrice("");
      setProductUnit("each");
      setProductCategory("Feed");
      setProductDescription("");
      setProductStock("10");
      setDealerName("");
      setDealerPhone("");
      setProductImage("");
      setNote("");
      setProductOpen(false);
      await loadSellerListings();
    } catch (error) {
      setNote(marketplaceErrorMessage(error, "Could not save product."));
    }
  };

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <View style={{ flex: 1 }}>
        <ScrollView
          scrollIndicatorInsets={{ bottom: contentInset }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 18,
            paddingTop: 18,
            paddingBottom: (showFloatingCart ? 96 : 28) + contentInset,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
            <ModuleHeader
              title="Marketplace"
              subtitle={
                mode === "purchase"
                  ? t("Order poultry supplies — add to cart and checkout.")
                  : mode === "orders"
                    ? t("Orders you paid for in the marketplace.")
                    : mode === "received"
                      ? t("Orders buyers placed for your listings.")
                      : t("Manage products you would like to offer to the community.")
              }
              tone="blue"
              trailing={
                mode === "sell" || mode === "received" ? (
                  <Pressable
                    accessibilityLabel={t("Received orders")}
                    accessibilityRole="button"
                    onPress={() => {
                      setMode("received");
                      setSellerOrderDetail(null);
                    }}
                    style={{
                      minHeight: 40,
                      flexDirection: "row",
                      alignItems: "center",
                      borderRadius: 12,
                      backgroundColor: mode === "received" ? "#EFF6FF" : colors.card,
                      borderWidth: 1,
                      borderColor: mode === "received" ? "#1D4ED8" : colors.line,
                      paddingHorizontal: 12,
                      gap: 6,
                    }}
                  >
                    <Ionicons
                      color={mode === "received" ? "#1D4ED8" : colors.ink}
                      name="file-tray-full-outline"
                      size={18}
                    />
                    <Text
                      style={{
                        color: mode === "received" ? "#1D4ED8" : colors.ink,
                        fontFamily: "Poppins_700Bold",
                        fontSize: 12,
                      }}
                    >
                      {sellerOrders.length
                        ? `${t("Received orders")} (${n(sellerOrders.length)})`
                        : t("Received orders")}
                      {sellerUnread > 0 ? ` · ${n(sellerUnread)} ${t("new")}` : ""}
                    </Text>
                  </Pressable>
                ) : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
                    <Pressable
                      accessibilityLabel={t("My orders")}
                      accessibilityRole="button"
                      onPress={() => {
                        setMode("orders");
                        setQuery("");
                        setCategory("All");
                      }}
                      style={{
                        minHeight: 40,
                        flexDirection: "row",
                        alignItems: "center",
                        borderRadius: 12,
                        backgroundColor: mode === "orders" ? "#EFF6FF" : colors.card,
                        borderWidth: 1,
                        borderColor: mode === "orders" ? "#1D4ED8" : colors.line,
                        paddingHorizontal: 12,
                        gap: 6,
                      }}
                    >
                      <Ionicons color={mode === "orders" ? "#1D4ED8" : colors.ink} name="receipt-outline" size={18} />
                      <Text
                        style={{
                          color: mode === "orders" ? "#1D4ED8" : colors.ink,
                          fontFamily: "Poppins_700Bold",
                          fontSize: 12,
                        }}
                      >
                        {orders.length ? `${t("Orders")} (${n(orders.length)})` : t("Orders")}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel={t("Open cart")}
                      accessibilityRole="button"
                      onPress={() => {
                        setMode("purchase");
                        setCartOpen(true);
                      }}
                      style={{
                        minHeight: 40,
                        flexDirection: "row",
                        alignItems: "center",
                        borderRadius: 12,
                        backgroundColor: itemCount ? colors.accent : colors.card,
                        borderWidth: 1,
                        borderColor: itemCount ? colors.accent : colors.line,
                        paddingHorizontal: 12,
                        gap: 6,
                      }}
                    >
                      <Ionicons color={itemCount ? "#FFFFFF" : colors.ink} name="cart-outline" size={18} />
                      <Text
                        style={{
                          color: itemCount ? "#FFFFFF" : colors.ink,
                          fontFamily: "Poppins_700Bold",
                          fontSize: 12,
                        }}
                      >
                        {itemCount ? n(itemCount) : t("Cart")}
                      </Text>
                    </Pressable>
                  </View>
                )
              }
            />

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  flexShrink: 0,
                  borderRadius: 14,
                  backgroundColor: colors.line,
                  padding: 4,
                  gap: 2,
                }}
              >
                {(
                  [
                    { key: "purchase" as const, label: t("Shop") },
                    { key: "sell" as const, label: t("Sell") },
                  ] as const
                ).map((item) => {
                  const selected =
                    item.key === "purchase"
                      ? mode === "purchase" || mode === "orders"
                      : mode === "sell" || mode === "received";
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityLabel={item.label}
                      onPress={() => {
                        setMode(item.key);
                        setQuery("");
                        setCategory("All");
                        setSellerOrderDetail(null);
                        setReceivedQuery("");
                        setReceivedStatus("All");
                      }}
                      style={{
                        minWidth: 88,
                        minHeight: 40,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 11,
                        backgroundColor: selected ? colors.card : "transparent",
                        paddingHorizontal: 12,
                      }}
                    >
                      <Text
                        style={{
                          color: selected ? colors.accent : colors.muted,
                          fontFamily: selected ? "Poppins_600SemiBold" : "Poppins_500Medium",
                          fontSize: 12,
                        }}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {mode === "purchase" ? (
                <View
                  style={{
                    flexGrow: 1,
                    flexShrink: 1,
                    minWidth: isTablet ? 220 : "100%",
                    height: 48,
                    flexDirection: "row",
                    alignItems: "center",
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 14,
                    backgroundColor: colors.card,
                    paddingHorizontal: 12,
                  }}
                >
                  <Ionicons color={colors.muted} name="search-outline" size={18} />
                  <TextInput
                    accessibilityLabel={t("Search marketplace")}
                    autoCapitalize="none"
                    onChangeText={setQuery}
                    placeholder={t("Search products, feed, chicks…")}
                    placeholderTextColor="#94A3B8"
                    returnKeyType="search"
                    style={{
                      flex: 1,
                      marginLeft: 8,
                      color: colors.ink,
                      fontFamily: "Poppins_400Regular",
                      fontSize: 13,
                    }}
                    value={query}
                  />
                  {query ? (
                    <Pressable onPress={() => setQuery("")} style={{ padding: 4 }}>
                      <Ionicons color={colors.muted} name="close-circle" size={18} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>

            {mode === "purchase" ? (
              <>
                <ScrollView horizontal contentContainerStyle={{ gap: 9, paddingBottom: 16 }} showsHorizontalScrollIndicator={false}>
                  {CATEGORIES.map((item) => {
                    const selected = item === category;
                    return (
                      <Pressable
                        key={item}
                        onPress={() => setCategory(item)}
                        style={{
                          minHeight: 38,
                          justifyContent: "center",
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: selected ? colors.accent : colors.line,
                          backgroundColor: selected ? colors.accent : colors.card,
                          paddingHorizontal: 16,
                        }}
                      >
                        <Text
                          style={{
                            color: selected ? "#FFFFFF" : colors.muted,
                            fontFamily: selected ? "Poppins_600SemiBold" : "Poppins_500Medium",
                            fontSize: 12,
                          }}
                        >
                          {t(item)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {note && mode === "purchase" ? (
                  <Text style={{ marginBottom: 10, color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {t(note)}
                  </Text>
                ) : null}

                {visibleProducts.length ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                    {visibleProducts.map((product) => (
                      <View key={product.id} style={{ width: cardWidth, padding: 6 }}>
                        <MarketProductCard
                          compact={!isTablet}
                          product={product}
                          quantityInCart={qtyById[product.id] ?? 0}
                          onAdd={() => void addItem(product, 1)}
                          onIncrease={() => void setQuantity(product.id, (qtyById[product.id] ?? 0) + 1)}
                          onDecrease={() => void setQuantity(product.id, (qtyById[product.id] ?? 0) - 1)}
                          onOpen={() => setDetail(product)}
                        />
                      </View>
                    ))}
                  </View>
                ) : (
                  <EmptyState
                    icon="search-outline"
                    title={catalogLoading ? "Loading products…" : "No matching products"}
                    description={
                      catalogLoading
                        ? "Fetching the live marketplace catalogue."
                        : "Try another search or category."
                    }
                  />
                )}
              </>
            ) : mode === "orders" ? (
              orders.length ? (
                <View style={{ gap: 10 }}>
                  {orders.map((order) => (
                    <Pressable
                      key={order.id}
                      accessibilityRole="button"
                      onPress={() => setBuyerOrderDetail(order)}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 16,
                        backgroundColor: colors.card,
                        padding: 14,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Text
                            numberOfLines={1}
                            style={{ flex: 1, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}
                          >
                            {t("Order")} {order.id.slice(0, 8)}
                          </Text>
                          <View
                            style={{
                              borderRadius: 8,
                              backgroundColor: "#DCFCE7",
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                            }}
                          >
                            <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                              {statusLabel(order.status)}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {new Date(order.createdAt).toLocaleString()}
                        </Text>
                        <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                          {n(order.itemCount)} {t("items")} · ₹{n(order.total)}
                        </Text>
                        <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                          {order.items
                            .slice(0, 2)
                            .map((item) => `${item.quantity}× ${t(item.name)}`)
                            .join(" · ")}
                          {order.items.length > 2 ? ` +${order.items.length - 2}` : ""}
                        </Text>
                      </View>
                      <Ionicons color={colors.muted} name="chevron-forward" size={20} />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <EmptyState
                  icon="receipt-outline"
                  title="No orders yet"
                  description="Shop products, pay at checkout, and your orders will show here."
                />
              )
            ) : mode === "received" ? (
              !demoUser ? (
                <EmptyState icon="storefront-outline" title="Seller listings are not available yet" description="Sign in to manage seller listings." />
              ) : !canSell ? (
                <View style={{ borderRadius: 18, backgroundColor: "#DCFCE7", padding: 18 }}>
                  <Text style={{ color: "#14532D", fontFamily: "Poppins_700Bold", fontSize: 18 }}>{t("Advance plan needed")}</Text>
                  <Text style={{ marginTop: 6, color: "#166534", fontFamily: "Poppins_400Regular", fontSize: 14, lineHeight: 21 }}>
                    {t("Selling on the marketplace is included in the Advance plan. Upgrade from your profile.")}
                  </Text>
                  <Pressable
                    onPress={() => router.push("/(tabs)/profile")}
                    style={{
                      minHeight: 46,
                      marginTop: 14,
                      alignSelf: "flex-start",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 12,
                      backgroundColor: "#15803D",
                      paddingHorizontal: 16,
                    }}
                  >
                    <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{t("Upgrade to Advance")}</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  {note ? (
                    <Text style={{ marginBottom: 10, color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                      {t(note)}
                    </Text>
                  ) : null}

                  <View
                    style={{
                      height: 48,
                      flexDirection: "row",
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor: colors.line,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      paddingHorizontal: 12,
                      marginBottom: 12,
                    }}
                  >
                    <Ionicons color={colors.muted} name="search-outline" size={18} />
                    <TextInput
                      accessibilityLabel={t("Search received orders")}
                      autoCapitalize="none"
                      onChangeText={setReceivedQuery}
                      placeholder={t("Search by order, phone, or product…")}
                      placeholderTextColor="#94A3B8"
                      returnKeyType="search"
                      style={{
                        flex: 1,
                        marginLeft: 8,
                        color: colors.ink,
                        fontFamily: "Poppins_400Regular",
                        fontSize: 13,
                      }}
                      value={receivedQuery}
                    />
                    {receivedQuery ? (
                      <Pressable onPress={() => setReceivedQuery("")} style={{ padding: 4 }}>
                        <Ionicons color={colors.muted} name="close-circle" size={18} />
                      </Pressable>
                    ) : null}
                  </View>

                  <ScrollView
                    horizontal
                    contentContainerStyle={{ gap: 8, paddingBottom: 14 }}
                    showsHorizontalScrollIndicator={false}
                  >
                    {RECEIVED_STATUS_FILTERS.map((status) => {
                      const selected = receivedStatus === status;
                      const label =
                        status === "All" ? t("All") : status === "cod" ? t("Cash on delivery") : t(status);
                      return (
                        <Pressable
                          key={status}
                          accessibilityLabel={label}
                          onPress={() => setReceivedStatus(status)}
                          style={{
                            minHeight: 38,
                            justifyContent: "center",
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: selected ? colors.accent : colors.line,
                            backgroundColor: selected ? colors.accent : colors.card,
                            paddingHorizontal: 14,
                          }}
                        >
                          <Text
                            style={{
                              color: selected ? "#FFFFFF" : colors.muted,
                              fontFamily: selected ? "Poppins_600SemiBold" : "Poppins_500Medium",
                              fontSize: 12,
                            }}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {!sellerOrders.length ? (
                    <EmptyState
                      icon="receipt-outline"
                      title="No received orders yet"
                      description="When buyers pay for your listings, orders show up here."
                    />
                  ) : visibleSellerOrders.length ? (
                    <ScrollView
                      nestedScrollEnabled
                      showsVerticalScrollIndicator
                      style={{ maxHeight: isWide ? 560 : 440 }}
                      contentContainerStyle={{ paddingBottom: 8 }}
                    >
                      <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                        {visibleSellerOrders.map((order) => {
                          const preview = order.items
                            .slice(0, 2)
                            .map((item) => `${item.quantity}× ${t(item.name)}`)
                            .join(" · ");
                          const extra = order.items.length > 2 ? ` +${order.items.length - 2}` : "";
                          return (
                            <View key={order.id} style={{ width: receivedOrderCardWidth, padding: 6 }}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`${t("Order")} ${order.id.slice(0, 8)}`}
                                onPress={() => setSellerOrderDetail(order)}
                                style={{
                                  minHeight: 168,
                                  borderWidth: 1,
                                  borderColor: colors.line,
                                  borderRadius: 18,
                                  backgroundColor: colors.card,
                                  padding: 14,
                                }}
                              >
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 8,
                                  }}
                                >
                                  <View
                                    style={{
                                      borderRadius: 8,
                                      backgroundColor: "#DCFCE7",
                                      paddingHorizontal: 8,
                                      paddingVertical: 4,
                                    }}
                                  >
                                    <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                                      {statusLabel(order.status)}
                                    </Text>
                                  </View>
                                  <Ionicons color={colors.muted} name="chevron-forward" size={18} />
                                </View>
                                <Text
                                  numberOfLines={1}
                                  style={{
                                    marginTop: 10,
                                    color: colors.primary,
                                    fontFamily: "Poppins_700Bold",
                                    fontSize: 15,
                                  }}
                                >
                                  {t("Order")} {order.id.slice(0, 8)}
                                </Text>
                                <Text
                                  numberOfLines={1}
                                  style={{
                                    marginTop: 4,
                                    color: colors.muted,
                                    fontFamily: "Poppins_400Regular",
                                    fontSize: 11,
                                  }}
                                >
                                  {new Date(order.created_at).toLocaleString()}
                                </Text>
                                <Text
                                  numberOfLines={2}
                                  style={{
                                    marginTop: 8,
                                    color: colors.ink,
                                    fontFamily: "Poppins_500Medium",
                                    fontSize: 12,
                                    lineHeight: 18,
                                  }}
                                >
                                  {preview}
                                  {extra}
                                </Text>
                                <Text
                                  style={{
                                    marginTop: 10,
                                    color: colors.ink,
                                    fontFamily: "Poppins_700Bold",
                                    fontSize: 16,
                                  }}
                                >
                                  ₹{n(order.total)}
                                </Text>
                                <Text
                                  style={{
                                    marginTop: 2,
                                    color: colors.muted,
                                    fontFamily: "Poppins_400Regular",
                                    fontSize: 12,
                                  }}
                                >
                                  {n(order.item_count)} {t("items")}
                                  {order.phone ? ` · ${order.phone}` : ""}
                                </Text>
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>
                  ) : (
                    <EmptyState
                      icon="search-outline"
                      title="No matching orders"
                      description="Try another search or status filter."
                    />
                  )}
                </>
              )
            ) : demoUser ? (
              canSell ? (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
                    <Text style={{ flex: 1, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                      {t("Your listings")}
                    </Text>
                    <Pressable
                      accessibilityLabel={t("Add a product")}
                      onPress={() => setProductOpen(true)}
                      style={{
                        width: 48,
                        height: 48,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 16,
                        backgroundColor: "#15803D",
                      }}
                    >
                      <Ionicons color="#FFFFFF" name="add" size={28} />
                    </Pressable>
                  </View>

                  {note && mode === "sell" ? (
                    <Text style={{ marginBottom: 10, color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                      {t(note)}
                    </Text>
                  ) : null}

                  {listings.length ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                      {listings.map((listing) => (
                        <View key={listing.id} style={{ width: width >= 720 ? "50%" : "100%", padding: 6 }}>
                          <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.card, overflow: "hidden" }}>
                            {listing.image_url ? (
                              <Image contentFit="cover" source={{ uri: listing.image_url }} style={{ width: "100%", height: 140 }} />
                            ) : (
                              <View style={{ height: 140, alignItems: "center", justifyContent: "center", backgroundColor: colors.cardSoft }}>
                                <PictureSymbol name={(listing.picture as PictureName) || "sack"} size={84} />
                              </View>
                            )}
                            <View style={{ padding: 12 }}>
                              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>{t(listing.name)}</Text>
                              <Text style={{ marginTop: 4, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 18 }}>₹{n(listing.price)}</Text>
                              <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 13 }}>
                                {listing.category} · {listing.stock} · {listing.status}
                              </Text>
                              <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 13 }}>{listing.dealer_name}</Text>
                              <Text style={{ marginTop: 2, color: "#0369A1", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{n(listing.dealer_phone)}</Text>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <EmptyState
                      icon="cube-outline"
                      title="No listings yet"
                      description="Add a product to start selling on the marketplace."
                    />
                  )}
                </>
              ) : (
                <View style={{ borderRadius: 18, backgroundColor: "#DCFCE7", padding: 18 }}>
                  <Text style={{ color: "#14532D", fontFamily: "Poppins_700Bold", fontSize: 18 }}>{t("Advance plan needed")}</Text>
                  <Text style={{ marginTop: 6, color: "#166534", fontFamily: "Poppins_400Regular", fontSize: 14, lineHeight: 21 }}>
                    {t("Selling on the marketplace is included in the Advance plan. Upgrade from your profile.")}
                  </Text>
                  <Pressable
                    onPress={() => router.push("/(tabs)/profile")}
                    style={{
                      minHeight: 46,
                      marginTop: 14,
                      alignSelf: "flex-start",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 12,
                      backgroundColor: "#15803D",
                      paddingHorizontal: 16,
                    }}
                  >
                    <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{t("Upgrade to Advance")}</Text>
                  </Pressable>
                </View>
              )
            ) : (
              <EmptyState icon="storefront-outline" title="Seller listings are not available yet" description="Sign in to manage seller listings." />
            )}
          </View>
        </ScrollView>

        {showFloatingCart ? (
          <Pressable
            accessibilityLabel={t("Open cart")}
            onPress={() => setCartOpen(true)}
            style={{
              position: "absolute",
              right: 20,
              // Phones: the bottom tab bar already clears the gesture bar (on iPhone it floats, so sit above it).
              // Tablets/web: clear the home indicator.
              bottom: (Platform.OS === "web" ? 24 : 20) + (bottomTabBar ? contentInset : insets.bottom),
              width: 58,
              height: 58,
              borderRadius: 29,
              backgroundColor: colors.accent,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: "#0F172A",
              shadowOpacity: 0.25,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 4 },
              elevation: 8,
            }}
          >
            <Ionicons color="#FFFFFF" name="cart" size={24} />
            <View
              style={{
                position: "absolute",
                top: -2,
                right: -2,
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: "#0F172A",
                borderWidth: 2,
                borderColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 4,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 10 }}>{n(itemCount)}</Text>
            </View>
          </Pressable>
        ) : null}
      </View>

      <CartSheet
        defaultPhone={demoUser?.phone ?? ""}
        visible={cartOpen}
        onClose={() => setCartOpen(false)}
        onViewOrders={() => setMode("orders")}
      />

      <FormModal onClose={() => setDetail(null)} size="large" title={detail ? detail.name : "Product"} visible={Boolean(detail)}>
        {detail ? (
          <View style={{ gap: 12 }}>
            <View style={{ height: 160, borderRadius: 16, backgroundColor: colors.cardSoft, alignItems: "center", justifyContent: "center" }}>
              <PictureSymbol name={detail.picture as PictureName} size={120} />
            </View>
            <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 12 }}>{t(detail.category)}</Text>
            <Text style={{ color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 13, lineHeight: 20 }}>{t(detail.description)}</Text>
            <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 22 }}>
              ₹{n(detail.price)} <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>{t(detail.unit)}</Text>
            </Text>
            <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{detail.dealerName}</Text>
            <Pressable onPress={() => void Linking.openURL(`tel:${detail.dealerPhone}`)}>
              <Text style={{ color: "#0369A1", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{n(detail.dealerPhone)}</Text>
            </Pressable>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <Pressable
                onPress={() => {
                  void addItem(detail, 1);
                  setDetail(null);
                }}
                style={{ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.accent }}
              >
                <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("Add to cart")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void addItem(detail, 1);
                  setDetail(null);
                  setCartOpen(true);
                }}
                style={{
                  flex: 1,
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.accent,
                  backgroundColor: "#F0FDF4",
                }}
              >
                <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("Buy now")}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </FormModal>

      <FormModal
        onClose={() => setSellerOrderDetail(null)}
        size="large"
        title="Order details"
        visible={Boolean(sellerOrderDetail)}
        footer={
          sellerOrderDetail ? (
            <View style={{ gap: 8 }}>
              {isDeliveredStatus(sellerOrderDetail.status) ? (
                <Pressable
                  disabled={invoiceBusy}
                  onPress={() =>
                    void shareOrderInvoice({
                      orderId: sellerOrderDetail.id,
                      createdAt: sellerOrderDetail.created_at,
                      status: sellerOrderDetail.status,
                      phone: sellerOrderDetail.phone,
                      deliveryNote: sellerOrderDetail.delivery_note,
                      paymentMethod: sellerOrderDetail.payment_method ?? undefined,
                      paymentId: sellerOrderDetail.payment_id ?? undefined,
                      subtotal: sellerOrderDetail.subtotal,
                      tax: sellerOrderDetail.tax,
                      total: sellerOrderDetail.total,
                      items: sellerOrderDetail.items.map((item) => ({
                        name: item.name,
                        category: item.category,
                        unit: item.unit,
                        quantity: item.quantity,
                        lineTotal: item.line_total,
                      })),
                    })
                  }
                  style={{
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.accent,
                    backgroundColor: "#F0FDF4",
                    opacity: invoiceBusy ? 0.7 : 1,
                  }}
                >
                  <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                    {invoiceBusy ? t("Preparing invoice…") : t("Download invoice")}
                  </Text>
                </Pressable>
              ) : null}
              {sellerStatusActions(sellerOrderDetail) ? (
                <Pressable
                  onPress={() => {
                    const action = sellerStatusActions(sellerOrderDetail);
                    if (!action) return;
                    void advanceSellerOrder(sellerOrderDetail.id, action.next);
                  }}
                  style={{
                    minHeight: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    backgroundColor: "#15803D",
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                    {sellerStatusActions(sellerOrderDetail)?.label}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null
        }
      >
        {sellerOrderDetail ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                  {t("Order")} {sellerOrderDetail.id.slice(0, 8)}
                </Text>
                <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {new Date(sellerOrderDetail.created_at).toLocaleString()}
                </Text>
              </View>
              <View
                style={{
                  borderRadius: 8,
                  backgroundColor: "#DCFCE7",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                }}
              >
                <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                  {statusLabel(sellerOrderDetail.status)}
                </Text>
              </View>
            </View>

            <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
              ₹{n(sellerOrderDetail.total)}
              {sellerOrderDetail.tax ? (
                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {" "}
                  ({t("incl. GST")})
                </Text>
              ) : null}
            </Text>
            <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 13 }}>
              {n(sellerOrderDetail.item_count)} {t("items")} · {t("Subtotal")} ₹{n(sellerOrderDetail.subtotal)}
              {sellerOrderDetail.tax ? ` · ${t("GST")} ₹${n(sellerOrderDetail.tax)}` : ""}
            </Text>

            <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 6 }}>
              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                {t("Items")} ({n(sellerOrderDetail.items.length)})
              </Text>
              {sellerOrderDetail.items.map((item) => (
                <View
                  key={`${sellerOrderDetail.id}-${item.product_id ?? item.name}`}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 12,
                    backgroundColor: colors.cardSoft,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                      {n(item.quantity)}× {t(item.name)}
                    </Text>
                    <Text numberOfLines={1} style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                      {t(item.category)} · {t(item.unit)}
                      {item.seller_status ? ` · ${statusLabel(item.seller_status)}` : ""}
                    </Text>
                  </View>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                    ₹{n(item.line_total)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 6 }}>
              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                {t("Buyer contact")}
              </Text>
              {sellerOrderDetail.phone ? (
                <Pressable onPress={() => void Linking.openURL(`tel:${sellerOrderDetail.phone}`)}>
                  <Text style={{ color: "#0369A1", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                    {sellerOrderDetail.phone}
                  </Text>
                </Pressable>
              ) : (
                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                  {t("No phone on this order")}
                </Text>
              )}
              {sellerOrderDetail.delivery_note ? (
                <Text style={{ color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 13, lineHeight: 20 }}>
                  {t("Delivery note")}: {sellerOrderDetail.delivery_note}
                </Text>
              ) : null}
              <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                {t("Payment")}:{" "}
                {sellerOrderDetail.payment_method === "cod"
                  ? t("Cash on delivery")
                  : sellerOrderDetail.payment_method?.toUpperCase() ?? "—"}
                {sellerOrderDetail.payment_id ? ` · ${sellerOrderDetail.payment_id}` : ""}
              </Text>
            </View>
          </View>
        ) : null}
      </FormModal>

      <FormModal
        onClose={() => setBuyerOrderDetail(null)}
        size="large"
        title="Order details"
        visible={Boolean(buyerOrderDetail)}
        footer={
          buyerOrderDetail && isDeliveredStatus(buyerOrderDetail.status) ? (
            <Pressable
              disabled={invoiceBusy}
              onPress={() =>
                void shareOrderInvoice({
                  orderId: buyerOrderDetail.id,
                  createdAt: buyerOrderDetail.createdAt,
                  status: buyerOrderDetail.status,
                  phone: buyerOrderDetail.phone,
                  deliveryNote: buyerOrderDetail.deliveryNote,
                  paymentMethod: buyerOrderDetail.paymentMethod,
                  paymentId: buyerOrderDetail.paymentId,
                  subtotal: buyerOrderDetail.subtotal,
                  tax: buyerOrderDetail.tax,
                  total: buyerOrderDetail.total,
                  items: buyerOrderDetail.items.map((item) => ({
                    name: item.name,
                    category: item.category,
                    unit: item.unit,
                    quantity: item.quantity,
                    lineTotal: item.price * item.quantity,
                  })),
                })
              }
              style={{
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundColor: "#15803D",
                opacity: invoiceBusy ? 0.7 : 1,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                {invoiceBusy ? t("Preparing invoice…") : t("Download invoice")}
              </Text>
            </Pressable>
          ) : buyerOrderDetail ? (
            <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, textAlign: "center" }}>
              {t("Invoice is available after the order is delivered.")}
            </Text>
          ) : null
        }
      >
        {buyerOrderDetail ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                  {t("Order")} {buyerOrderDetail.id.slice(0, 8)}
                </Text>
                <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {new Date(buyerOrderDetail.createdAt).toLocaleString()}
                </Text>
              </View>
              <View
                style={{
                  borderRadius: 8,
                  backgroundColor: "#DCFCE7",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                }}
              >
                <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                  {statusLabel(buyerOrderDetail.status)}
                </Text>
              </View>
            </View>

            <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
              ₹{n(buyerOrderDetail.total)}
              {buyerOrderDetail.tax ? (
                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                  {" "}
                  ({t("incl. GST")})
                </Text>
              ) : null}
            </Text>
            <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 13 }}>
              {n(buyerOrderDetail.itemCount)} {t("items")} · {t("Subtotal")} ₹{n(buyerOrderDetail.subtotal)}
              {buyerOrderDetail.tax ? ` · ${t("GST")} ₹${n(buyerOrderDetail.tax)}` : ""}
            </Text>

            <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 6 }}>
              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                {t("Items")} ({n(buyerOrderDetail.items.length)})
              </Text>
              {buyerOrderDetail.items.map((item) => (
                <View
                  key={`${buyerOrderDetail.id}-${item.productId}`}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 12,
                    backgroundColor: colors.cardSoft,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                      {n(item.quantity)}× {t(item.name)}
                    </Text>
                    <Text numberOfLines={1} style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                      {t(item.category)} · {t(item.unit)}
                    </Text>
                  </View>
                  <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                    ₹{n(item.price * item.quantity)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 6 }}>
              <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {t("Payment")}:{" "}
                {buyerOrderDetail.paymentMethod === "cod"
                  ? t("Cash on delivery")
                  : buyerOrderDetail.paymentMethod?.toUpperCase() ?? "—"}
                {buyerOrderDetail.paymentId ? ` · ${buyerOrderDetail.paymentId}` : ""}
              </Text>
              {buyerOrderDetail.deliveryNote ? (
                <Text style={{ color: colors.ink, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                  {t("Delivery note")}: {buyerOrderDetail.deliveryNote}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
      </FormModal>

      <FormModal onClose={() => setProductOpen(false)} title="Add a product" visible={productOpen}>
        <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
          <View style={{ gap: 10 }}>
            <Pressable
              accessibilityLabel={t("Add photo")}
              onPress={() =>
                void pickImage()
                  .then((uri) => uri && setProductImage(uri))
                  .catch((error: unknown) => setNote(error instanceof Error ? error.message : "Choose a product photo."))
              }
              style={{
                minHeight: 120,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 16,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: "#94A3B8",
                backgroundColor: colors.cardSoft,
              }}
            >
              {productImage ? (
                <Image contentFit="cover" source={{ uri: productImage }} style={{ width: "100%", height: 140, borderRadius: 16 }} />
              ) : (
                <>
                  <Ionicons color="#15803D" name="camera" size={28} />
                  <Text style={{ marginTop: 6, color: "#15803D", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{t("Add photo")}</Text>
                </>
              )}
            </Pressable>
            <TextInput
              onChangeText={setProductName}
              placeholder={t("Product name")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={productName}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {SELL_CATEGORIES.map((item) => {
                const selected = productCategory === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => setProductCategory(item)}
                    style={{
                      minHeight: 36,
                      justifyContent: "center",
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: selected ? "#15803D" : colors.line,
                      backgroundColor: selected ? "#DCFCE7" : colors.card,
                      paddingHorizontal: 12,
                    }}
                  >
                    <Text style={{ color: selected ? "#14532D" : colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                      {t(item)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              onChangeText={setProductDescription}
              placeholder={t("Description")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 72, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={productDescription}
              multiline
            />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={setProductPrice}
              placeholder={t("Price")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={productPrice}
            />
            <TextInput
              onChangeText={setProductUnit}
              placeholder={t("Unit (each, per bag…)")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={productUnit}
            />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setProductStock}
              placeholder={t("Stock quantity")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={productStock}
            />
            <TextInput
              onChangeText={setDealerName}
              placeholder={t("Dealer name")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={dealerName}
            />
            <TextInput
              keyboardType="phone-pad"
              onChangeText={setDealerPhone}
              placeholder={t("Dealer phone")}
              placeholderTextColor="#94A3B8"
              style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.cardSoft }}
              value={dealerPhone}
            />
            {note ? <Text style={{ color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t(note)}</Text> : null}
            <Pressable onPress={() => void saveProduct()} style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#15803D" }}>
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Save product")}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </FormModal>
    </SafeAreaView>
  );
}
