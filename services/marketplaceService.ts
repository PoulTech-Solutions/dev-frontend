import type { CartLine, MarketProduct, PlacedOrder } from "../store/useCartStore";
import { getApiErrorMessage } from "../utils/apiErrors";
import { api } from "./api";

export type MarketplaceCategory = "Chicks" | "Feed" | "Equipment";

export interface MarketplaceProductDto {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  unit: string;
  rating: string;
  stock: string;
  stock_qty: number;
  picture: string;
  image_url: string | null;
  dealer_name: string;
  dealer_phone: string;
  status: string;
  seller_user_id: string | null;
}

export interface MarketplaceCartLineDto {
  product_id: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  picture: string;
  dealer_name: string;
  quantity: number;
  line_total: number;
}

export interface MarketplaceCartDto {
  items: MarketplaceCartLineDto[];
  item_count: number;
  subtotal: number;
  tax: number;
  total: number;
  gst_percent: number;
}

export interface MarketplaceCheckoutDto {
  order_id: string;
  total_paise: number;
  currency: string;
  razorpay_order_id: string;
  razorpay_key_id: string;
  mock_mode: boolean;
  expires_at: string | null;
  subtotal: number;
  tax: number;
  total: number;
}

export interface MarketplaceOrderItemDto {
  product_id: string | null;
  name: string;
  category: string;
  unit: string;
  price: number;
  picture: string;
  dealer_name: string;
  quantity: number;
  line_total: number;
  seller_user_id: string | null;
  seller_status: string;
}

export interface MarketplaceOrderDto {
  id: string;
  user_id: string;
  created_at: string;
  status: string;
  delivery_note: string;
  phone: string;
  items: MarketplaceOrderItemDto[];
  item_count: number;
  subtotal: number;
  tax: number;
  total: number;
  payment_id: string | null;
  payment_method: string | null;
}

export interface PagedProducts {
  items: MarketplaceProductDto[];
  total: number;
  limit: number;
  offset: number;
}

function randomKey(prefix = "mkt") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function toMarketProduct(dto: MarketplaceProductDto): MarketProduct {
  return {
    id: dto.id,
    name: dto.name,
    category: dto.category,
    description: dto.description,
    price: dto.price,
    unit: dto.unit,
    rating: dto.rating,
    stock: dto.stock,
    picture: dto.picture,
    dealerName: dto.dealer_name,
    dealerPhone: dto.dealer_phone,
    imageUrl: dto.image_url,
    stockQty: dto.stock_qty,
    status: dto.status,
  };
}

export function toCartLine(dto: MarketplaceCartLineDto): CartLine {
  return {
    productId: dto.product_id,
    name: dto.name,
    category: dto.category,
    unit: dto.unit,
    price: dto.price,
    picture: dto.picture,
    dealerName: dto.dealer_name,
    quantity: dto.quantity,
  };
}

export function toPlacedOrder(dto: MarketplaceOrderDto): PlacedOrder {
  const status =
    dto.status === "placed" ||
    dto.status === "paid" ||
    dto.status === "confirmed" ||
    dto.status === "delivered"
      ? dto.status
      : dto.status === "pending_payment"
        ? "placed"
        : "paid";
  return {
    id: dto.id,
    userId: dto.user_id,
    createdAt: dto.created_at,
    status,
    deliveryNote: dto.delivery_note,
    phone: dto.phone,
    items: dto.items.map((item) => ({
      productId: item.product_id ?? `${dto.id}-${item.name}`,
      name: item.name,
      category: item.category,
      unit: item.unit,
      price: item.price,
      picture: item.picture,
      dealerName: item.dealer_name,
      quantity: item.quantity,
    })),
    itemCount: dto.item_count,
    subtotal: dto.subtotal,
    tax: dto.tax,
    total: dto.total,
    paymentId: dto.payment_id ?? undefined,
    paymentMethod:
      dto.payment_method === "upi" ||
      dto.payment_method === "card" ||
      dto.payment_method === "netbanking"
        ? dto.payment_method
        : undefined,
  };
}

export async function listMarketplaceProducts(params?: {
  q?: string;
  category?: string;
  limit?: number;
  offset?: number;
}): Promise<PagedProducts> {
  const { data } = await api.get<PagedProducts>("/marketplace/products", { params });
  return data;
}

export async function getMarketplaceProduct(productId: string): Promise<MarketplaceProductDto> {
  const { data } = await api.get<MarketplaceProductDto>(`/marketplace/products/${productId}`);
  return data;
}

export async function getMarketplaceCart(): Promise<MarketplaceCartDto> {
  const { data } = await api.get<MarketplaceCartDto>("/marketplace/cart");
  return data;
}

export async function upsertCartItem(productId: string, quantity: number): Promise<MarketplaceCartDto> {
  const { data } = await api.put<MarketplaceCartDto>("/marketplace/cart/items", {
    product_id: productId,
    quantity,
  });
  return data;
}

export async function setCartItemQty(productId: string, quantity: number): Promise<MarketplaceCartDto> {
  const { data } = await api.patch<MarketplaceCartDto>(`/marketplace/cart/items/${productId}`, {
    quantity,
  });
  return data;
}

export async function removeCartItem(productId: string): Promise<MarketplaceCartDto> {
  const { data } = await api.delete<MarketplaceCartDto>(`/marketplace/cart/items/${productId}`);
  return data;
}

export async function clearMarketplaceCart(): Promise<MarketplaceCartDto> {
  const { data } = await api.delete<MarketplaceCartDto>("/marketplace/cart");
  return data;
}

export async function startMarketplaceCheckout(input: {
  phone: string;
  delivery_note?: string;
  idempotency_key?: string;
}): Promise<MarketplaceCheckoutDto> {
  const { data } = await api.post<MarketplaceCheckoutDto>("/marketplace/checkout", {
    phone: input.phone,
    delivery_note: input.delivery_note ?? "",
    idempotency_key: input.idempotency_key ?? randomKey("chk"),
  });
  return data;
}

export async function verifyMarketplaceCheckout(input: {
  order_id: string;
  razorpay_payment_id: string;
  razorpay_order_id?: string | null;
  razorpay_signature?: string | null;
  payment_method?: "upi" | "card" | "netbanking";
}): Promise<MarketplaceOrderDto> {
  const { data } = await api.post<MarketplaceOrderDto>("/marketplace/checkout/verify", {
    order_id: input.order_id,
    razorpay_payment_id: input.razorpay_payment_id,
    razorpay_order_id: input.razorpay_order_id,
    razorpay_signature: input.razorpay_signature,
    payment_method: input.payment_method ?? "upi",
  });
  return data;
}

export async function listBuyerOrders(params?: {
  limit?: number;
  offset?: number;
}): Promise<{ items: MarketplaceOrderDto[]; total: number }> {
  const { data } = await api.get<{ items: MarketplaceOrderDto[]; total: number }>("/marketplace/orders", {
    params,
  });
  return data;
}

export async function listSellerProducts(params?: {
  limit?: number;
  offset?: number;
}): Promise<PagedProducts> {
  const { data } = await api.get<PagedProducts>("/marketplace/seller/products", { params });
  return data;
}

export async function createSellerProduct(body: {
  name: string;
  category: MarketplaceCategory;
  description?: string;
  price: number;
  unit: string;
  picture?: string;
  image_url?: string | null;
  stock_qty?: number;
  dealer_name: string;
  dealer_phone: string;
  status?: "draft" | "active" | "paused";
}): Promise<MarketplaceProductDto> {
  const { data } = await api.post<MarketplaceProductDto>("/marketplace/seller/products", {
    description: "",
    picture: "sack",
    stock_qty: 1,
    status: "active",
    ...body,
  });
  return data;
}

export async function deleteSellerProduct(productId: string): Promise<void> {
  await api.delete(`/marketplace/seller/products/${productId}`);
}

export function marketplaceErrorMessage(error: unknown, fallback = "Something went wrong"): string {
  return getApiErrorMessage(error) ?? (error instanceof Error ? error.message : fallback);
}
