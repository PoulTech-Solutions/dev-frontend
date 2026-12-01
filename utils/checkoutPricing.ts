/** Same rule as platform billing: GST in basis points (1800 = 18%). */
export const MARKETPLACE_GST_BPS = 1800;

export type CheckoutPricing = {
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  gstPercent: number;
};

export function computeGstPricing(subtotalInr: number, gstBps = MARKETPLACE_GST_BPS): CheckoutPricing {
  const subtotalPaise = Math.max(0, Math.round(subtotalInr * 100));
  const taxPaise = Math.floor((subtotalPaise * gstBps) / 10_000);
  return {
    subtotalPaise,
    taxPaise,
    totalPaise: subtotalPaise + taxPaise,
    gstPercent: gstBps / 100,
  };
}

export function formatPaiseAsInr(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
