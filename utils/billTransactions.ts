/**
 * Bill Book transactions: payment status worked out from the amounts the
 * backend already stores (amount_inr / received_inr / balance_inr).
 * No extra backend field is needed for the status.
 */

import { parsePriorIncludes } from "./invoiceBankRemarks";

export type PaymentStatus = "paid" | "partial" | "pending";
export type TransactionStatus = PaymentStatus | "cancelled" | "rolled";
export type TransactionFilter = "all" | TransactionStatus;

/** Payment modes accepted by the backend (`pay_mode`). */
export type PayMode = "cash" | "upi" | "bank" | "cheque" | "credit" | "other";

/** Modes the owner can pick when money is received. */
export const RECEIVED_PAY_MODES: { id: PayMode; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank" },
  { id: "cheque", label: "Cheque" },
];

/**
 * ASSUMPTION (not yet confirmed with the client): a fully unpaid bill is saved
 * with pay_mode "credit", the backend's own value for sale on credit.
 */
export const PENDING_PAY_MODE: PayMode = "credit";

export const PAYMENT_STATUS_OPTIONS: { id: PaymentStatus; label: string }[] = [
  { id: "pending", label: "Pending" },
  { id: "partial", label: "Partially paid" },
  { id: "paid", label: "Paid" },
];

export const TRANSACTION_FILTERS: { id: TransactionFilter; label: string }[] = [
  { id: "all", label: "All statuses" },
  { id: "paid", label: "Paid" },
  { id: "partial", label: "Partially paid" },
  { id: "pending", label: "Pending" },
  { id: "cancelled", label: "Cancelled" },
  { id: "rolled", label: "Included in another bill" },
];

/** One saved row of a bill, as the backend stores it (a multi-item bill has several). */
export interface BillLine {
  saleId: string;
  amountInr: number;
  receivedInr: number;
  quantity: number;
  rateInr: number;
  hamaliInr: number;
  transportInr: number;
  totalTaxInr: number;
  gstRatePct: number;
  hsn?: string;
  /** For "Edit" (cancel and re-issue): the row as it was saved. */
  billKind?: string;
  qtyUnitKey?: string;
  item?: string;
  /** Rolled-in open balances from other sheds on this farm (included in amount_inr). */
  includedPriorInr?: number;
}

export interface InvoicePaymentContext {
  includedPriorInr?: number;
  priorIncludes?: { amountInr: number }[];
}

/** Prior rolled into this sale row (DB column, PRIOR: remarks, or invoice header). */
export function resolvedIncludedPriorInr(
  line: BillLine,
  invoice?: InvoicePaymentContext,
  remarks?: string | null,
): number {
  if (line.includedPriorInr != null && line.includedPriorInr > 0) {
    return roundPaise(line.includedPriorInr);
  }
  const fromRemarks = parsePriorIncludes(remarks).reduce((sum, part) => sum + part.amountInr, 0);
  if (fromRemarks > 0) return roundPaise(fromRemarks);
  const headerPrior =
    invoice?.includedPriorInr ??
    invoice?.priorIncludes?.reduce((sum, part) => sum + part.amountInr, 0) ??
    0;
  if (headerPrior > 0) return roundPaise(headerPrior);
  return 0;
}

export function enrichLinesForPayment(
  lines: BillLine[] | undefined,
  invoice?: InvoicePaymentContext,
): BillLine[] {
  if (!lines?.length) return [];
  return lines.map((line, index) => {
    const prior = resolvedIncludedPriorInr(line, index === 0 ? invoice : undefined);
    if (prior <= 0) return line;
    return { ...line, includedPriorInr: prior };
  });
}

/**
 * Later payments go through PATCH /mitra/units/{unit}/billing/{sale}. The current
 * backend recalculates the row total on every PATCH as quantity × rate, without
 * hamali/transport and with GST from the shed's billing settings. So a payment
 * update is only allowed when that recalculation gives back the goods amount.
 * Hamali/transport are then left out of the bill total and shown as not
 * collected (agreed with the product owner, 17 Dec 2026).
 * Returns null when it is safe, otherwise the reason it is blocked.
 * Remove this check once the backend keeps the saved total on payment updates.
 */
export function paymentUpdateBlocker(
  lines: BillLine[] | undefined,
  settings: { is_gst_registered: boolean; default_gst_rate_pct?: number | string | null } | undefined,
): string | null {
  if (!lines?.length) return "This bill has no saved rows on the server.";
  if (!settings) return "Loading billing settings…";
  for (const line of lines) {
    if (line.hsn || line.totalTaxInr > 0) {
      return "GST bills can be updated after the next server update.";
    }
    const rate = line.gstRatePct > 0 ? line.gstRatePct : Number(settings.default_gst_rate_pct ?? 0) || 0;
    if (settings.is_gst_registered && rate > 0) {
      return "GST bills can be updated after the next server update.";
    }
    // Saved total is goods + hamali + transport + optional prior, goods+addons+prior, or goods only (after payment update).
    const goods = roundPaise(line.quantity * line.rateInr);
    const withAddons = roundPaise(goods + line.hamaliInr + line.transportInr);
    const withPrior = roundPaise(withAddons + (line.includedPriorInr ?? 0));
    if (
      Math.abs(goods - line.amountInr) > 0.01 &&
      Math.abs(withAddons - line.amountInr) > 0.01 &&
      Math.abs(withPrior - line.amountInr) > 0.01
    ) {
      return "Bills priced in a different unit (for example rate per tray, quantity in eggs) can be updated after the next server update.";
    }
  }
  return null;
}

export function paymentUpdateBlockerForInvoice(
  invoice: InvoicePaymentContext & { lines?: BillLine[] },
  settings: { is_gst_registered: boolean; default_gst_rate_pct?: number | string | null } | undefined,
): string | null {
  return paymentUpdateBlocker(enrichLinesForPayment(invoice.lines, invoice), settings);
}

export function goodsBalanceDueForInvoice(
  invoice: InvoicePaymentContext & { lines?: BillLine[] },
): number {
  return goodsBalanceDue(enrichLinesForPayment(invoice.lines, invoice));
}

const EPSILON = 0.005;

export function roundPaise(value: number): number {
  return Math.round(value * 100) / 100;
}

export function paymentStatus(total: number, received: number): PaymentStatus {
  if (received <= EPSILON) return total <= EPSILON ? "paid" : "pending";
  if (received + EPSILON >= total) return "paid";
  return "partial";
}

export function transactionStatus(record: {
  total: number;
  receivedInr?: number;
  voided?: boolean;
  rolledIntoInvoiceNo?: string;
}): TransactionStatus {
  if (record.voided) return "cancelled";
  if (record.rolledIntoInvoiceNo) return "rolled";
  // Old local (offline) invoices without a received amount were full payments.
  const received = record.receivedInr ?? record.total;
  return paymentStatus(record.total, received);
}

export function balanceDue(record: {
  total: number;
  receivedInr?: number;
  balanceDueInr?: number;
  rolledIntoInvoiceNo?: string;
}): number {
  if (record.rolledIntoInvoiceNo) return 0;
  if (typeof record.balanceDueInr === "number") return Math.max(0, roundPaise(record.balanceDueInr));
  const received = record.receivedInr ?? record.total;
  return Math.max(0, roundPaise(record.total - received));
}

export function statusLabel(status: TransactionStatus): string {
  switch (status) {
    case "paid":
      return "Paid";
    case "partial":
      return "Partially paid";
    case "pending":
      return "Pending";
    case "cancelled":
      return "Cancelled";
    case "rolled":
      return "Included in another bill";
  }
}

export function statusColors(status: TransactionStatus, isDark: boolean): { fg: string; bg: string; border: string } {
  switch (status) {
    case "paid":
      return isDark
        ? { fg: "#86EFAC", bg: "#14532D", border: "#166534" }
        : { fg: "#166534", bg: "#DCFCE7", border: "#86EFAC" };
    case "partial":
      return isDark
        ? { fg: "#FCD34D", bg: "#78350F", border: "#92400E" }
        : { fg: "#92400E", bg: "#FEF3C7", border: "#FCD34D" };
    case "pending":
      return isDark
        ? { fg: "#FCA5A5", bg: "#7F1D1D", border: "#991B1B" }
        : { fg: "#B91C1C", bg: "#FEE2E2", border: "#FCA5A5" };
    case "cancelled":
      return isDark
        ? { fg: "#CBD5E1", bg: "#334155", border: "#475569" }
        : { fg: "#475569", bg: "#F1F5F9", border: "#CBD5E1" };
    case "rolled":
      return isDark
        ? { fg: "#BAE6FD", bg: "#0C4A6E", border: "#0284C7" }
        : { fg: "#0369A1", bg: "#E0F2FE", border: "#7DD3FC" };
  }
}

export function payModeLabel(mode: string | null | undefined): string {
  switch ((mode ?? "").toLowerCase()) {
    case "cash":
      return "Cash";
    case "upi":
      return "UPI";
    case "bank":
      return "Bank";
    case "cheque":
      return "Cheque";
    case "credit":
      return "Credit";
    case "other":
      return "Other";
    default:
      return "";
  }
}

export interface TransactionTotals {
  billed: number;
  received: number;
  pending: number;
  count: number;
}

/** Summary cards. Cancelled bills are left out of every total. */
export function summarizeTransactions(
  records: Array<{
    total: number;
    receivedInr?: number;
    balanceDueInr?: number;
    voided?: boolean;
    rolledIntoInvoiceNo?: string;
  }>,
): TransactionTotals {
  let billed = 0;
  let received = 0;
  let pending = 0;
  let count = 0;
  for (const record of records) {
    if (record.voided) continue;
    count += 1;
    if (record.rolledIntoInvoiceNo) continue;
    billed += record.total;
    received += record.receivedInr ?? record.total;
    pending += balanceDue(record);
  }
  return { billed: roundPaise(billed), received: roundPaise(received), pending: roundPaise(pending), count };
}

/**
 * Received amount to save on a new bill for the chosen status.
 * Returns null when a partial amount is missing or not between 0 and the total.
 */
export function receivedForStatus(status: PaymentStatus, total: number, partialInput: string): number | null {
  if (status === "paid") return roundPaise(total);
  if (status === "pending") return 0;
  const value = Number(partialInput.trim());
  if (!partialInput.trim() || !Number.isFinite(value)) return null;
  const amount = roundPaise(value);
  if (amount <= 0 || amount >= roundPaise(total)) return null;
  return amount;
}

export interface SalePaymentLine {
  id: string;
  amount: number;
  received: number;
}

/**
 * Spreads a later payment over the line rows of one invoice (a multi-item bill
 * is stored as several rows sharing one invoice number), oldest row first.
 * Returns the new received amount for each row that changes.
 */
export function allocatePayment(lines: SalePaymentLine[], payment: number): { id: string; received: number }[] {
  let left = roundPaise(payment);
  const updates: { id: string; received: number }[] = [];
  for (const line of lines) {
    if (left <= EPSILON) break;
    const due = roundPaise(line.amount - line.received);
    if (due <= EPSILON) continue;
    const pay = Math.min(due, left);
    updates.push({ id: line.id, received: roundPaise(line.received + pay) });
    left = roundPaise(left - pay);
  }
  return updates;
}

export type TransactionSortKey = "date" | "party" | "amount" | "balance";

/** Payment-mode filter options on the Transactions table. */
export const TRANSACTION_PAY_MODE_FILTERS: { id: string; label: string }[] = [
  { id: "all", label: "All modes" },
  { id: "cash", label: "Cash" },
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank" },
  { id: "cheque", label: "Cheque" },
  { id: "credit", label: "Credit" },
  { id: "other", label: "Other" },
];

/** Goods value of a row as the server recalculates it on a payment update (quantity × rate). */
export function lineGoodsAmount(line: BillLine): number {
  return roundPaise(line.quantity * line.rateInr);
}

/**
 * Row total the server keeps on PATCH (goods + hamali + transport + included prior, or goods-only after addon strip).
 */
export function lineBillAmount(line: BillLine): number {
  const goods = lineGoodsAmount(line);
  const withAddons = roundPaise(goods + line.hamaliInr + line.transportInr);
  const withPrior = roundPaise(withAddons + (line.includedPriorInr ?? 0));
  if (Math.abs(line.amountInr - withPrior) <= 0.01) return withPrior;
  if (Math.abs(line.amountInr - withAddons) <= 0.01) return withAddons;
  if (Math.abs(line.amountInr - goods) <= 0.01) return goods;
  return roundPaise(line.amountInr);
}

/** Hamali + transport on the bill. */
export function billAddonTotal(lines: BillLine[] | undefined): number {
  return roundPaise((lines ?? []).reduce((sum, line) => sum + line.hamaliInr + line.transportInr, 0));
}

/**
 * True once a payment update has taken hamali/transport out of the saved total:
 * the row still lists the charges, but its amount equals the goods value only.
 */
export function addonsExcluded(lines: BillLine[] | undefined): boolean {
  return (lines ?? []).some(
    (line) =>
      line.hamaliInr + line.transportInr > 0 &&
      line.totalTaxInr <= 0 &&
      Math.abs(line.amountInr - lineGoodsAmount(line)) <= 0.01,
  );
}

/** Balance that a status update can collect on the server-backed row amounts. */
export function goodsBalanceDue(lines: BillLine[] | undefined): number {
  return roundPaise(
    (lines ?? []).reduce((sum, line) => sum + Math.max(0, lineBillAmount(line) - line.receivedInr), 0),
  );
}

