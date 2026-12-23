/** Encode/decode optional bank fields inside Mitra billing remarks. */

export type InvoiceBankFields = {
  accountHolder?: string;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  upi?: string;
};

const BANK_PREFIX = "BANK:";
/** Marks a bill that was re-issued from an edited one: "REPLACES:<old invoice no>". */
const REPLACES_PREFIX = "REPLACES:";
/** Customer's unpaid balance on earlier bills when this bill was made: "PREV:<amount>|<bill no>,<bill no>". */
const PREVIOUS_PREFIX = "PREV:";

export type PreviousBalanceSnapshot = { amountInr: number; invoiceNos: string[] };

export function encodeInvoiceRemarks(input: {
  partyAddress?: string;
  partyContact?: string;
  bank?: InvoiceBankFields;
  replacesInvoiceNo?: string;
  previousBalance?: PreviousBalanceSnapshot;
}): string | null {
  const parts: string[] = [];
  if (input.partyAddress?.trim()) parts.push(input.partyAddress.trim());
  if (input.partyContact?.trim()) parts.push(input.partyContact.trim());
  const bank = input.bank;
  if (bank) {
    const payload = [
      bank.accountHolder?.trim() || "",
      bank.bankName?.trim() || "",
      bank.accountNumber?.trim() || "",
      bank.ifsc?.trim() || "",
      bank.upi?.trim() || "",
    ].join("|");
    if (payload.replace(/\|/g, "").length > 0) parts.push(`${BANK_PREFIX}${payload}`);
  }
  if (input.replacesInvoiceNo?.trim()) parts.push(`${REPLACES_PREFIX}${input.replacesInvoiceNo.trim()}`);
  if (input.previousBalance && input.previousBalance.amountInr > 0) {
    // Remarks are capped at 2000 characters by the backend: keep at most 10 bill numbers.
    const nos = input.previousBalance.invoiceNos.slice(0, 10).join(",");
    parts.push(`${PREVIOUS_PREFIX}${input.previousBalance.amountInr.toFixed(2)}|${nos}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

export function parseInvoiceRemarks(remarks: string | null | undefined): {
  partyAddress?: string;
  partyContact?: string;
  bank: InvoiceBankFields;
  replacesInvoiceNo?: string;
  previousBalance?: PreviousBalanceSnapshot;
} {
  const parts = (remarks ?? "")
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean);
  const bankPart = parts.find((part) => part.startsWith(BANK_PREFIX));
  const replacesPart = parts.find((part) => part.startsWith(REPLACES_PREFIX));
  const previousPart = parts.find((part) => part.startsWith(PREVIOUS_PREFIX));
  const other = parts.filter(
    (part) => !part.startsWith(BANK_PREFIX) && !part.startsWith(REPLACES_PREFIX) && !part.startsWith(PREVIOUS_PREFIX),
  );
  let previousBalance: PreviousBalanceSnapshot | undefined;
  if (previousPart) {
    const [amount, nos] = previousPart.slice(PREVIOUS_PREFIX.length).split("|");
    const amountInr = Number(amount);
    if (Number.isFinite(amountInr) && amountInr > 0) {
      previousBalance = { amountInr, invoiceNos: (nos ?? "").split(",").map((no) => no.trim()).filter(Boolean) };
    }
  }
  const bank: InvoiceBankFields = {};
  if (bankPart) {
    const [holder, name, number, ifsc, upi] = bankPart.slice(BANK_PREFIX.length).split("|");
    if (holder) bank.accountHolder = holder;
    if (name) bank.bankName = name;
    if (number) bank.accountNumber = number;
    if (ifsc) bank.ifsc = ifsc;
    if (upi) bank.upi = upi;
  }
  return {
    partyAddress: other[0],
    partyContact: other[1],
    bank,
    replacesInvoiceNo: replacesPart ? replacesPart.slice(REPLACES_PREFIX.length) || undefined : undefined,
    previousBalance,
  };
}

/** Helvetica in jsPDF breaks on · ₹ and many Unicode glyphs — keep PDF text ASCII-safe. */
export function sanitizeInvoicePdfText(value: string): string {
  return value
    .replace(/₹/g, "Rs.")
    .replace(/[·•]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
