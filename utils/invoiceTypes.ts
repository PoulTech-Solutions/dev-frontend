export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceData {
  invoiceNumber: string;
  customerName: string;
  /** Owner / contact person name (shown under the farm brand when different). */
  sellerName: string;
  sellerPhone?: string;
  sellerEmail?: string;
  /** Farm name on the invoice header and Bill From. */
  businessName?: string;
  /** Shed name on this bill. */
  sellerShed?: string;
  /** Farm or shed address shown in the account block. */
  sellerAddress?: string;
  /** Customer address and phone printed on the bill. */
  partyAddress?: string;
  partyContact?: string;
  invoiceDate: string;
  items: InvoiceItem[];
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
