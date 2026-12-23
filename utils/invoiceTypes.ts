export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceData {
  invoiceNumber: string;
  customerName: string;
  /** Owner / contact person name (Bill From + signatory). */
  sellerName: string;
  sellerPhone?: string;
  sellerEmail?: string;
  /** Farm name on the invoice header. */
  businessName?: string;
  /** Shed name on this bill. */
  sellerShed?: string;
  /** Farm or shed address shown under the farm header. */
  sellerAddress?: string;
  /** Customer address and phone printed on the bill. */
  partyAddress?: string;
  partyContact?: string;
  /** Bank account block on the invoice (plain text, no boxes). */
  accountHolder?: string;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  upi?: string;
  invoiceDate: string;
  /** Saved payment mode key (cash, upi, bank, cheque, credit, other). */
  payMode?: string;
  /** Cancelled bills print a CANCELLED mark. */
  voided?: boolean;
  /** Customer's unpaid balance on earlier bills when this bill was made (not part of this bill's amount). */
  previousBalanceInr?: number;
  previousBillNos?: string[];
  items: InvoiceItem[];
  /** Non-GST charges printed as separate lines (hamali / transport). */
  hamaliInr?: number;
  transportInr?: number;
  receivedInr?: number;
  balanceDueInr?: number;
  /** Present only when this invoice includes GST. */
  gst?: {
    ratePct: number;
    sellerGstin: string;
    buyerGstin?: string;
    hsn?: string;
    placeOfSupply: string;
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    totalTax: number;
    grand: number;
  };
  /** Defaults to ₹ on HTML / Rs. on PDF (Helvetica). */
  currency?: string;
}
