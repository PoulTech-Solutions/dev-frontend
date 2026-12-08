/** Encode/decode optional bank fields inside Mitra billing remarks. */

export type InvoiceBankFields = {
  accountHolder?: string;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  upi?: string;
};

const BANK_PREFIX = "BANK:";

export function encodeInvoiceRemarks(input: {
  partyAddress?: string;
  partyContact?: string;
  bank?: InvoiceBankFields;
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
  return parts.length ? parts.join(" · ") : null;
}

export function parseInvoiceRemarks(remarks: string | null | undefined): {
  partyAddress?: string;
  partyContact?: string;
  bank: InvoiceBankFields;
} {
  const parts = (remarks ?? "")
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean);
  const bankPart = parts.find((part) => part.startsWith(BANK_PREFIX));
  const other = parts.filter((part) => !part.startsWith(BANK_PREFIX));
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
