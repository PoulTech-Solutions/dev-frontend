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
/** Prior balance rolled onto this invoice: "PRIOR:PT-1:100.00|PT-2:50.00". */
const PRIOR_PREFIX = "PRIOR:";
/** Source invoice rolled into a collecting invoice: "ROLLED_INTO:PT-3". */
const ROLLED_INTO_PREFIX = "ROLLED_INTO:";

export function encodeInvoiceRemarks(input: {
  partyAddress?: string;
  partyContact?: string;
  bank?: InvoiceBankFields;
  replacesInvoiceNo?: string;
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
  return parts.length ? parts.join(" · ") : null;
}

export type PriorIncludeRef = { invoiceNo: string; amountInr: number };

export function parsePriorIncludes(remarks: string | null | undefined): PriorIncludeRef[] {
  const parts = (remarks ?? "")
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean);
  const priorPart = parts.find((part) => part.startsWith(PRIOR_PREFIX));
  if (!priorPart) return [];
  const body = priorPart.slice(PRIOR_PREFIX.length);
  const out: PriorIncludeRef[] = [];
  for (const chunk of body.split("|")) {
    const sep = chunk.indexOf(":");
    if (sep < 1) continue;
    const invoiceNo = chunk.slice(0, sep).trim();
    const amountInr = Number(chunk.slice(sep + 1));
    if (!invoiceNo || !Number.isFinite(amountInr)) continue;
    out.push({ invoiceNo, amountInr });
  }
  return out;
}

export function parseRolledIntoInvoice(remarks: string | null | undefined): string | undefined {
  const parts = (remarks ?? "")
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean);
  const rolled = parts.find((part) => part.startsWith(ROLLED_INTO_PREFIX));
  return rolled ? rolled.slice(ROLLED_INTO_PREFIX.length).trim() || undefined : undefined;
}

export function parseInvoiceRemarks(remarks: string | null | undefined): {
  partyAddress?: string;
  partyContact?: string;
  bank: InvoiceBankFields;
  replacesInvoiceNo?: string;
  priorIncludes: PriorIncludeRef[];
  rolledIntoInvoiceNo?: string;
} {
  const parts = (remarks ?? "")
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean);
  const bankPart = parts.find((part) => part.startsWith(BANK_PREFIX));
  const replacesPart = parts.find((part) => part.startsWith(REPLACES_PREFIX));
  const other = parts.filter(
    (part) =>
      !part.startsWith(BANK_PREFIX) &&
      !part.startsWith(REPLACES_PREFIX) &&
      !part.startsWith(PRIOR_PREFIX) &&
      !part.startsWith(ROLLED_INTO_PREFIX),
  );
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
    priorIncludes: parsePriorIncludes(remarks),
    rolledIntoInvoiceNo: parseRolledIntoInvoice(remarks),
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
