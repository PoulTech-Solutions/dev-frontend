import { create } from "zustand";
import {
  clearMarketplaceCart,
  getBuyerOrder,
  getMarketplaceCart,
  listBuyerOrders,
  marketplaceErrorMessage,
  removeCartItem,
  setCartItemQty,
  startMarketplaceCheckout,
  toCartLine,
  toPlacedOrder,
  upsertCartItem,
  verifyMarketplaceCheckout,
  type MarketplaceCheckoutDto,
} from "../services/marketplaceService";

export type MarketProduct = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  unit: string;
  rating: string;
  stock: string;
  picture: string;
  dealerName: string;
  dealerPhone: string;
  imageUrl?: string | null;
  stockQty?: number;
  status?: string;
};

export type CartLine = {
  productId: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  picture: string;
  dealerName: string;
  quantity: number;
};

export type PlacedOrder = {
  id: string;
  userId: string;
  createdAt: string;
  status: "placed" | "paid" | "cod" | "confirmed" | "delivered";
  deliveryNote: string;
  phone: string;
  items: CartLine[];
  itemCount: number;
  /** Cart merchandise total (INR, before GST). */
  subtotal: number;
  /** GST amount (INR). */
  tax: number;
  /** Amount paid (INR, subtotal + tax). */
  total: number;
  paymentId?: string;
  paymentMethod?: "upi" | "card" | "netbanking" | "cod";
  paymentStatus?: string;
  checkoutId?: string;
};

interface CartState {
  userId: string | null;
  lines: CartLine[];
  orders: PlacedOrder[];
  cartSubtotal: number;
  cartTax: number;
  cartTotalAmount: number;
  hydrated: boolean;
  busy: boolean;
  lastError: string | null;
  hydrate: (userId: string) => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  addItem: (product: MarketProduct, qty?: number) => Promise<void>;
  setQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  beginCheckout: (input: {
    phone: string;
    deliveryNote: string;
  }) => Promise<MarketplaceCheckoutDto>;
  completeCheckout: (input: {
    checkout: MarketplaceCheckoutDto;
    paymentId: string;
    paymentMethod: "upi" | "card" | "netbanking" | "cod";
    orderId?: string;
    signature?: string;
  }) => Promise<PlacedOrder>;
}

function applyCartDto(
  set: (partial: Partial<CartState>) => void,
  cart: Awaited<ReturnType<typeof getMarketplaceCart>>,
) {
  set({
    lines: cart.items.map(toCartLine),
    cartSubtotal: cart.subtotal,
    cartTax: cart.tax,
    cartTotalAmount: cart.total,
    lastError: null,
  });
}

export function cartItemCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}

export const useCartStore = create<CartState>((set, get) => ({
  userId: null,
  lines: [],
  orders: [],
  cartSubtotal: 0,
  cartTax: 0,
  cartTotalAmount: 0,
  hydrated: false,
  busy: false,
  lastError: null,

  hydrate: async (userId) => {
    set({ userId, busy: true, lastError: null });
    try {
      const [cart, orders] = await Promise.all([
        getMarketplaceCart(),
        listBuyerOrders({ limit: 50, offset: 0 }),
      ]);
      set({
        lines: cart.items.map(toCartLine),
        cartSubtotal: cart.subtotal,
        cartTax: cart.tax,
        cartTotalAmount: cart.total,
        orders: orders.items.map(toPlacedOrder),
        hydrated: true,
        busy: false,
        lastError: null,
      });
    } catch (error) {
      set({
        lines: [],
        orders: [],
        cartSubtotal: 0,
        cartTax: 0,
        cartTotalAmount: 0,
        hydrated: true,
        busy: false,
        lastError: marketplaceErrorMessage(error, "Could not load marketplace cart."),
      });
    }
  },

  refreshCart: async () => {
    if (!get().userId) return;
    const cart = await getMarketplaceCart();
    applyCartDto(set, cart);
  },

  refreshOrders: async () => {
    if (!get().userId) return;
    const orders = await listBuyerOrders({ limit: 50, offset: 0 });
    set({ orders: orders.items.map(toPlacedOrder) });
  },

  addItem: async (product, qty = 1) => {
    if (!get().userId) return;
    set({ busy: true, lastError: null });
    try {
      const existing = get().lines.find((line) => line.productId === product.id);
      const nextQty = (existing?.quantity ?? 0) + Math.max(1, qty);
      const cart = await upsertCartItem(product.id, nextQty);
      applyCartDto(set, cart);
    } catch (error) {
      set({ lastError: marketplaceErrorMessage(error, "Could not update cart.") });
      throw error;
    } finally {
      set({ busy: false });
    }
  },

  setQuantity: async (productId, quantity) => {
    if (!get().userId) return;
    set({ busy: true, lastError: null });
    try {
      const cart = await setCartItemQty(productId, Math.max(0, quantity));
      applyCartDto(set, cart);
    } catch (error) {
      set({ lastError: marketplaceErrorMessage(error, "Could not update quantity.") });
      throw error;
    } finally {
      set({ busy: false });
    }
  },

  removeItem: async (productId) => {
    if (!get().userId) return;
    set({ busy: true, lastError: null });
    try {
      const cart = await removeCartItem(productId);
      applyCartDto(set, cart);
    } catch (error) {
      set({ lastError: marketplaceErrorMessage(error, "Could not remove item.") });
      throw error;
    } finally {
      set({ busy: false });
    }
  },

  clearCart: async () => {
    if (!get().userId) return;
    set({ busy: true, lastError: null });
    try {
      const cart = await clearMarketplaceCart();
      applyCartDto(set, cart);
    } catch (error) {
      set({ lastError: marketplaceErrorMessage(error, "Could not clear cart.") });
      throw error;
    } finally {
      set({ busy: false });
    }
  },

  beginCheckout: async ({ phone, deliveryNote }) => {
    if (!get().userId) throw new Error("Sign in to checkout.");
    return startMarketplaceCheckout({
      phone: phone.trim(),
      delivery_note: deliveryNote.trim(),
    });
  },

  completeCheckout: async ({ checkout, paymentId, paymentMethod, orderId, signature }) => {
    let order = await verifyMarketplaceCheckout({
      order_id: checkout.order_id,
      razorpay_payment_id: paymentId,
      razorpay_order_id: orderId ?? checkout.razorpay_order_id,
      razorpay_signature: signature,
      payment_method: paymentMethod,
    });
    // COD never needs capture polling; online pay may lag behind verify/webhook.
    const isCod =
      paymentMethod === "cod" || order.payment_method === "cod" || order.status === "cod";
    if (
      !isCod &&
      (order.status === "placed" ||
        order.status === "pending_payment" ||
        (order.payment_status && order.payment_status !== "captured"))
    ) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        try {
          const polled = await getBuyerOrder(order.id);
          order = polled;
          if (
            polled.status !== "placed" &&
            polled.status !== "pending_payment" &&
            (polled.payment_status == null || polled.payment_status === "captured")
          ) {
            break;
          }
        } catch {
          break;
        }
      }
    }
    const placed = toPlacedOrder(order);
    set({
      lines: [],
      cartSubtotal: 0,
      cartTax: 0,
      cartTotalAmount: 0,
      orders: [placed, ...get().orders.filter((item) => item.id !== placed.id)],
    });
    return placed;
  },
}));
