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
  /**
   * Farm / business name for the invoice header, watermark, and Bill From.
   * Falls back to sellerName when omitted.
   */
  businessName?: string;
  invoiceDate: string;
  items: InvoiceItem[];
  /** Defaults to ₹ on HTML / Rs. on PDF (Helvetica). */
  currency?: string;
}
