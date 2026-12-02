import { Platform } from "react-native";

export type RazorpayPrefill = {
  name?: string;
  email?: string;
  contact?: string;
};

export type RazorpayCheckoutInput = {
  key: string;
  orderId: string;
  amountPaise: number;
  currency?: string;
  name?: string;
  description?: string;
  prefill?: RazorpayPrefill;
};

export type RazorpayCheckoutSuccess = {
  paymentId: string;
  orderId: string;
  signature: string;
};

export class RazorpayCheckoutError extends Error {
  code: "cancelled" | "failed" | "unavailable";

  constructor(message: string, code: "cancelled" | "failed" | "unavailable" = "failed") {
    super(message);
    this.name = "RazorpayCheckoutError";
    this.code = code;
  }
}

type RazorpayWebHandler = {
  open: () => void;
  on: (event: "payment.failed", cb: (response: { error?: { description?: string } }) => void) => void;
};

type RazorpayWebConstructor = new (options: Record<string, unknown>) => RazorpayWebHandler;

declare global {
  interface Window {
    Razorpay?: RazorpayWebConstructor;
  }
}

let checkoutScriptPromise: Promise<void> | null = null;

function loadCheckoutScript(): Promise<void> {
  if (typeof document === "undefined") {
    return Promise.reject(new RazorpayCheckoutError("Razorpay Checkout is only available in a browser.", "unavailable"));
  }
  if (window.Razorpay) return Promise.resolve();
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-poultech-razorpay="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new RazorpayCheckoutError("Could not load Razorpay Checkout.", "unavailable")),
      );
      if (window.Razorpay) resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.poultechRazorpay = "1";
    script.onload = () => resolve();
    script.onerror = () => {
      checkoutScriptPromise = null;
      reject(new RazorpayCheckoutError("Could not load Razorpay Checkout.", "unavailable"));
    };
    document.body.appendChild(script);
  });
  return checkoutScriptPromise;
}

async function openWebCheckout(input: RazorpayCheckoutInput): Promise<RazorpayCheckoutSuccess> {
  await loadCheckoutScript();
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new RazorpayCheckoutError("Razorpay Checkout is unavailable.", "unavailable");
  }

  return new Promise((resolve, reject) => {
    const options: Record<string, unknown> = {
      key: input.key,
      amount: input.amountPaise,
      currency: input.currency ?? "INR",
      name: input.name ?? "PoulTech",
      description: input.description ?? "Payment",
      order_id: input.orderId,
      prefill: {
        name: input.prefill?.name ?? "",
        email: input.prefill?.email ?? "",
        contact: input.prefill?.contact ?? "",
      },
      theme: { color: "#15803D" },
      handler: (response: {
        razorpay_payment_id?: string;
        razorpay_order_id?: string;
        razorpay_signature?: string;
      }) => {
        if (!response.razorpay_payment_id || !response.razorpay_order_id || !response.razorpay_signature) {
          reject(new RazorpayCheckoutError("Payment completed without a valid Razorpay response.", "failed"));
          return;
        }
        resolve({
          paymentId: response.razorpay_payment_id,
          orderId: response.razorpay_order_id,
          signature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => {
          reject(new RazorpayCheckoutError("Payment cancelled.", "cancelled"));
        },
      },
    };

    try {
      const rzp = new RazorpayCtor(options);
      rzp.on("payment.failed", (response) => {
        reject(
          new RazorpayCheckoutError(
            response?.error?.description || "Payment failed. Try again or use another method.",
            "failed",
          ),
        );
      });
      rzp.open();
    } catch (error) {
      reject(
        error instanceof RazorpayCheckoutError
          ? error
          : new RazorpayCheckoutError(
              error instanceof Error ? error.message : "Could not open Razorpay Checkout.",
              "failed",
            ),
      );
    }
  });
}

async function openNativeCheckout(input: RazorpayCheckoutInput): Promise<RazorpayCheckoutSuccess> {
  // Native-only dependency; keep out of web bundle evaluation when possible.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RazorpayCheckout = require("react-native-razorpay").default as {
    open: (options: Record<string, unknown>) => Promise<Record<string, string>>;
  };

  try {
    const result = await RazorpayCheckout.open({
      key: input.key,
      amount: String(input.amountPaise),
      currency: input.currency ?? "INR",
      name: input.name ?? "PoulTech",
      description: input.description ?? "Payment",
      order_id: input.orderId,
      prefill: {
        name: input.prefill?.name ?? "",
        email: input.prefill?.email ?? "",
        contact: input.prefill?.contact ?? "",
      },
      theme: { color: "#15803D" },
    });

    const paymentId = result.razorpay_payment_id;
    const orderId = result.razorpay_order_id;
    const signature = result.razorpay_signature;
    if (!paymentId || !orderId || !signature) {
      throw new RazorpayCheckoutError("Payment completed without a valid Razorpay response.", "failed");
    }
    return { paymentId, orderId, signature };
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "description" in error
        ? String((error as { description?: string }).description ?? "")
        : error instanceof Error
          ? error.message
          : "";
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? Number((error as { code?: number }).code)
        : undefined;
    if (code === 0 || /cancel/i.test(message)) {
      throw new RazorpayCheckoutError(message || "Payment cancelled.", "cancelled");
    }
    throw new RazorpayCheckoutError(message || "Payment failed. Try again or use another method.", "failed");
  }
}

/** Opens Razorpay Standard Checkout (web Checkout.js or native SDK). */
export async function openRazorpayCheckout(input: RazorpayCheckoutInput): Promise<RazorpayCheckoutSuccess> {
  if (!input.key?.trim()) {
    throw new RazorpayCheckoutError("Missing Razorpay key. Check API RAZORPAY_KEY_ID.", "unavailable");
  }
  if (!input.orderId?.trim()) {
    throw new RazorpayCheckoutError("Missing Razorpay order id.", "unavailable");
  }
  if (Platform.OS === "web") {
    return openWebCheckout(input);
  }
  return openNativeCheckout(input);
}
