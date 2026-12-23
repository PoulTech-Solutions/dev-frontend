import * as FileSystem from "expo-file-system/legacy";
import * as Linking from "expo-linking";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { InvoiceRecord } from "../services/invoiceStorage";
import type { InvoiceData } from "./invoiceTypes";
import { createInvoiceHtml } from "./invoiceHtml";
import { loadInvoiceFooterImage } from "./invoiceLogo";

export type { InvoiceData, InvoiceItem } from "./invoiceTypes";

export async function generateInvoicePdf(data: InvoiceData): Promise<string> {
  const directory = FileSystem.documentDirectory;
  if (!directory) throw new Error("Invoice storage is unavailable on this device.");

  const footerImageDataUri = await loadInvoiceFooterImage();
  const { uri: temporaryUri } = await Print.printToFileAsync({
    html: createInvoiceHtml(data, footerImageDataUri),
  });
  const invoiceDirectory = `${directory}invoices/`;
  await FileSystem.makeDirectoryAsync(invoiceDirectory, { intermediates: true });

  const destination = `${invoiceDirectory}${data.invoiceNumber}.pdf`;
  const existing = await FileSystem.getInfoAsync(destination);
  if (existing.exists) await FileSystem.deleteAsync(destination);
  await FileSystem.copyAsync({ from: temporaryUri, to: destination });
  return destination;
}

export async function openInvoicePdf(invoice: InvoiceRecord): Promise<void> {
  if (!invoice.pdfUri) throw new Error("The saved invoice PDF could not be found.");
  await Linking.openURL(invoice.pdfUri);
}

export async function shareInvoicePdf(invoice: InvoiceRecord): Promise<void> {
  if (!invoice.pdfUri) throw new Error("The saved invoice PDF could not be found.");
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("PDF sharing is not available on this device.");
  }
  await Sharing.shareAsync(invoice.pdfUri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
    dialogTitle: `Invoice ${invoice.invoiceNumber}`,
  });
}

function invoiceShareText(invoice: InvoiceRecord): string {
  return `Invoice ${invoice.invoiceNumber}\n${invoice.customerName}\n${invoice.invoiceDate}\nTotal ₹${invoice.total.toFixed(2)}\n${invoice.businessName || invoice.sellerName}`;
}

export async function shareInvoiceOnWhatsApp(invoice: InvoiceRecord): Promise<void> {
  const message = invoiceShareText(invoice);
  const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) throw new Error("WhatsApp is not available on this device.");
  await Linking.openURL(url);
  if (invoice.pdfUri && (await Sharing.isAvailableAsync())) {
    await Sharing.shareAsync(invoice.pdfUri, { mimeType: "application/pdf", dialogTitle: "Invoice PDF" });
  }
}

export async function shareInvoiceByEmail(invoice: InvoiceRecord): Promise<void> {
  const message = invoiceShareText(invoice);
  const url = `mailto:?subject=${encodeURIComponent(`Invoice ${invoice.invoiceNumber}`)}&body=${encodeURIComponent(message)}`;
  await Linking.openURL(url);
}
