import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CartSheet } from "../../../components/marketplace/CartSheet";
import { MarketProductCard } from "../../../components/marketplace/MarketProductCard";
import { EmptyState } from "../../../components/ui/EmptyState";
import { FormModal } from "../../../components/ui/FormModal";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { PictureSymbol, type PictureName } from "../../../components/ui/PictureSymbol";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import {
  createSellerProduct,
  listMarketplaceProducts,
  listSellerProducts,
  marketplaceErrorMessage,
  toMarketProduct,
  type MarketplaceCategory,
  type MarketplaceProductDto,
} from "../../../services/marketplaceService";
import { pickImage } from "../../../services/pickImage";
import { useAuthStore } from "../../../store/useAuthStore";
import {
  cartItemCount,
  useCartStore,
  type MarketProduct,
} from "../../../store/useCartStore";
import { useSubscriptionStore } from "../../../store/useSubscriptionStore";
import { useLanguage } from "../../../utils/i18n";

const CATEGORIES = ["All", "Chicks", "Feed", "Equipment"] as const;
type Category = (typeof CATEGORIES)[number];
const SELL_CATEGORIES: MarketplaceCategory[] = ["Chicks", "Feed", "Equipment"];

export default function MarketplaceFeedScreen() {
  const router = useRouter();
  const { width } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const pageBg = pageToneColor("blue", isDark, colors.page);
  const { t, n } = useLanguage();
  const { mode: requestedMode } = useLocalSearchParams<{ mode?: string }>();
  const demoUser = useAuthStore((state) => state.user);
  const planId = useSubscriptionStore((state) => state.planId);
  const hydratePlan = useSubscriptionStore((state) => state.hydrate);
  const canSell = planId === "advance";

  const hydrateCart = useCartStore((state) => state.hydrate);
  const lines = useCartStore((state) => state.lines);
  const orders = useCartStore((state) => state.orders);
  const addItem = useCartStore((state) => state.addItem);
  const setQuantity = useCartStore((state) => state.setQuantity);

  const [catalog, setCatalog] = useState<MarketProduct[]>([]);
  const [listings, setListings] = useState<MarketplaceProductDto[]>([]);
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
  const [mode, setMode] = useState<"purchase" | "sell" | "orders">(
    requestedMode === "sell" ? "sell" : requestedMode === "orders" ? "orders" : "purchase",
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("All");

  const contentWidth = Math.min(width - 36, 1180);
  const isWide = width >= 900;
  const isTablet = width >= 640;
  const columns = isWide ? 4 : isTablet ? 3 : 2;
  const cardWidth = `${100 / columns}%` as const;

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
      return;
    }
    try {
      const page = await listSellerProducts({ limit: 100, offset: 0 });
      setListings(page.items);
    } catch (error) {
      setListings([]);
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

  useEffect(() => {
    if (!demoUser?.id) return;
    if (mode === "purchase") void loadCatalogue();
    if (mode === "sell" && canSell) void loadSellerListings();
  }, [demoUser?.id, mode, canSell, loadCatalogue, loadSellerListings]);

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
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 18,
            paddingTop: 18,
            paddingBottom: showFloatingCart ? 96 : 28,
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
                    : t("Manage products you would like to offer to the community.")
              }
              tone="blue"
              trailing={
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
                    { key: "purchase", label: t("Shop") },
                    { key: "sell", label: t("Sell") },
                  ] as const
                ).map((item) => {
                  const selected = mode === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityLabel={item.label}
                      onPress={() => {
                        setMode(item.key);
                        setQuery("");
                        setCategory("All");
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
                <View style={{ gap: 12 }}>
                  {orders.map((order) => (
                    <View
                      key={order.id}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 16,
                        backgroundColor: colors.card,
                        padding: 14,
                        gap: 8,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                            {t("Order")} {order.id.slice(0, 8)}
                          </Text>
                          <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                            {new Date(order.createdAt).toLocaleString()} · {t(order.status)}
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
                            {t(order.status)}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                        {n(order.itemCount)} {t("items")} · ₹{n(order.total)}
                        {order.tax ? ` (${t("incl. GST")})` : ""}
                      </Text>
                      {order.items.slice(0, 4).map((item) => (
                        <Text
                          key={`${order.id}-${item.productId}`}
                          style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}
                        >
                          {n(item.quantity)}× {t(item.name)}
                        </Text>
                      ))}
                      {order.paymentId ? (
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {t("Payment")}: {order.paymentMethod?.toUpperCase() ?? "—"} · {order.paymentId}
                        </Text>
                      ) : null}
                      {order.phone ? (
                        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {t("Phone number")}: {order.phone}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : (
                <EmptyState
                  icon="receipt-outline"
                  title="No orders yet"
                  description="Shop products, pay at checkout, and your orders will show here."
                />
              )
            ) : demoUser ? (
              canSell ? (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
                    <Text style={{ flex: 1, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>{t("Your listings")}</Text>
                    <Pressable
                      accessibilityLabel={t("Add a product")}
                      onPress={() => setProductOpen(true)}
                      style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: "#15803D" }}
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
              bottom: Platform.OS === "web" ? 24 : 20,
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

      <FormModal onClose={() => setProductOpen(false)} title="Add a product" visible={productOpen}>
        <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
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
