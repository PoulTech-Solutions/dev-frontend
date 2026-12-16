import { jsPDF } from "jspdf";
import type { InvoiceRecord } from "../services/invoiceStorage";
import { sanitizeInvoicePdfText } from "./invoiceBankRemarks";
import type { InvoiceData } from "./invoiceTypes";
import { loadInvoiceLogo } from "./invoiceLogo";

export type { InvoiceData, InvoiceItem } from "./invoiceTypes";

/** Soft logo-only watermark — no farm name text. */
function drawWatermark(pdf: jsPDF, logoDataUri: string) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const logoSize = 36;
  const centerX = pageWidth / 2;
  const centerY = pageHeight / 2;

  pdf.saveGraphicsState();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const GState = (pdf as any).GState as new (opts: { opacity: number }) => unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (pdf as any).setGState(new GState({ opacity: 0.05 }));
  pdf.addImage(logoDataUri, "PNG", centerX - logoSize / 2, centerY - logoSize / 2, logoSize, logoSize);
  pdf.restoreGraphicsState();
}

function drawPhoneIcon(pdf: jsPDF, x: number, y: number) {
  pdf.setDrawColor(100, 116, 139);
  pdf.setFillColor(100, 116, 139);
  pdf.setLineWidth(0.35);
  pdf.roundedRect(x, y - 2.2, 2.6, 3.4, 0.45, 0.45, "S");
  pdf.circle(x + 1.3, y + 0.7, 0.25, "F");
}

function drawPinIcon(pdf: jsPDF, x: number, y: number) {
  pdf.setDrawColor(100, 116, 139);
  pdf.setFillColor(100, 116, 139);
  pdf.setLineWidth(0.35);
  pdf.circle(x + 1.2, y - 1.1, 1.15, "S");
  pdf.circle(x + 1.2, y - 1.1, 0.35, "F");
  pdf.line(x + 1.2, y + 0.1, x + 1.2, y + 1.5);
}

function createPdf(data: InvoiceData, logoDataUri: string) {
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const left = 18;
  const right = pageWidth - 18;
  const currency = data.currency ?? "Rs.";
  const money = (value: number) => `${currency} ${value.toFixed(2)}`;
  const total = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const businessName = sanitizeInvoicePdfText(data.businessName?.trim() || data.sellerName);
  const ownerName = sanitizeInvoicePdfText(data.sellerName.trim() || businessName);

  drawWatermark(pdf, logoDataUri);

  pdf.setFillColor(20, 83, 45);
  pdf.rect(0, 0, pageWidth, 6, "F");
  pdf.addImage(logoDataUri, "PNG", left, 12, 14, 14);
  pdf.setTextColor(11, 42, 91);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text(businessName, left + 18, 18);
  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  let headerY = 23;
  if (data.sellerShed) {
    pdf.text(sanitizeInvoicePdfText(data.sellerShed), left + 18, headerY);
    headerY += 4;
  }
  if (data.sellerAddress) {
    const addressLines = pdf.splitTextToSize(sanitizeInvoicePdfText(data.sellerAddress), 95) as string[];
    pdf.text(addressLines, left + 18, headerY);
    headerY += addressLines.length * 3.6;
  }
  const contactBits = [data.sellerPhone, data.sellerEmail]
    .filter(Boolean)
    .map((value) => sanitizeInvoicePdfText(String(value)))
    .join(" | ");
  if (contactBits) {
    pdf.text(contactBits, left + 18, headerY);
    headerY += 4;
  }

  pdf.setTextColor(20, 83, 45);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text("INVOICE", right, 20, { align: "right" });
  pdf.setTextColor(71, 85, 105);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(sanitizeInvoicePdfText(data.invoiceNumber), right, 27, { align: "right" });
  pdf.text(`Date: ${sanitizeInvoicePdfText(data.invoiceDate)}`, right, 33, { align: "right" });

  const ruleY = Math.max(48, headerY + 4);
  pdf.setDrawColor(20, 83, 45);
  pdf.setLineWidth(0.6);
  pdf.line(left, ruleY, right, ruleY);

  const metaTop = ruleY + 10;
  const billToX = pageWidth / 2;
  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text("BILL FROM", left, metaTop);
  pdf.text("BILL TO", billToX, metaTop);
  pdf.setTextColor(23, 32, 51);
  pdf.setFontSize(11);
  pdf.text(ownerName, left, metaTop + 7);
  pdf.setFont("helvetica", "bold");
  pdf.text(sanitizeInvoicePdfText(data.customerName), billToX, metaTop + 8);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  let toY = metaTop + 16;
  if (data.partyAddress) {
    drawPinIcon(pdf, billToX, toY);
    const partyLines = pdf.splitTextToSize(sanitizeInvoicePdfText(data.partyAddress), 72) as string[];
    pdf.text(partyLines, billToX + 6, toY);
    toY += Math.max(6, partyLines.length * 4.2 + 2);
  }
  if (data.partyContact) {
    drawPhoneIcon(pdf, billToX, toY);
    pdf.text(sanitizeInvoicePdfText(data.partyContact), billToX + 6, toY);
    toY += 7;
  }

  // Columns: # | Item | Qty | Unit price | Amount
  const colNum = left + 4;
  const colItem = left + 14;
  const colQty = left + 118;
  const colUnit = left + 142;
  const colAmt = right;
  const itemWidth = colQty - colItem - 4;
  const tableTop = Math.max(metaTop + 28, toY + 8);

  pdf.setFillColor(241, 245, 249);
  pdf.rect(left, tableTop, right - left, 9, "F");
  pdf.setTextColor(51, 65, 85);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text("#", colNum, tableTop + 6, { align: "center" });
  pdf.text("ITEM", colItem, tableTop + 6);
  pdf.text("QTY", colQty, tableTop + 6, { align: "right" });
  pdf.text("UNIT PRICE", colUnit, tableTop + 6, { align: "right" });
  pdf.text("AMOUNT", colAmt, tableTop + 6, { align: "right" });

  let rowY = tableTop + 9;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  data.items.forEach((item, index) => {
    const itemText = sanitizeInvoicePdfText(item.description);
    const descriptionLines = pdf.splitTextToSize(itemText, itemWidth) as string[];
    const rowHeight = Math.max(11, descriptionLines.length * 4.2 + 5);
    pdf.setTextColor(23, 32, 51);
    pdf.text(String(index + 1), colNum, rowY + 6, { align: "center" });
    pdf.text(descriptionLines, colItem, rowY + 6);
    pdf.text(String(item.quantity), colQty, rowY + 6, { align: "right" });
    pdf.text(money(item.unitPrice), colUnit, rowY + 6, { align: "right" });
    pdf.text(money(item.quantity * item.unitPrice), colAmt, rowY + 6, { align: "right" });
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.25);
    pdf.line(left, rowY + rowHeight, right, rowY + rowHeight);
    rowY += rowHeight;
  });

  const hamali = data.hamaliInr ?? 0;
  const transport = data.transportInr ?? 0;
  if (hamali > 0 || transport > 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    const addonRows: Array<[string, number]> = [];
    if (hamali > 0) addonRows.push(["Hamali", hamali]);
    if (transport > 0) addonRows.push(["Transport", transport]);
    addonRows.forEach(([label, value]) => {
      pdf.setTextColor(23, 32, 51);
      pdf.text(label, colItem, rowY + 6);
      pdf.text(money(value), colAmt, rowY + 6, { align: "right" });
      pdf.setDrawColor(226, 232, 240);
      pdf.line(left, rowY + 11, right, rowY + 11);
      rowY += 11;
    });
  }

  const addonsTotal = hamali + transport;
  const totalTop = rowY + 10;
  pdf.setTextColor(71, 85, 105);
  pdf.setFontSize(10);
  pdf.text("Subtotal", right - 64, totalTop);
  pdf.text(money(data.gst?.taxable ?? total), right, totalTop, { align: "right" });
  let dueY = totalTop + 12;
  if (data.gst) {
    const taxRows: Array<[string, number]> = [
      ["CGST", data.gst.cgst],
      ["SGST", data.gst.sgst],
      ["IGST", data.gst.igst],
    ];
    taxRows.forEach(([label, value], index) => {
      const y = totalTop + 6 + index * 5;
      pdf.text(label, right - 64, y);
      pdf.text(money(value), right, y, { align: "right" });
    });
    dueY = totalTop + 26;
  }
  pdf.setDrawColor(20, 83, 45);
  pdf.setLineWidth(0.6);
  pdf.line(right - 78, dueY - 5, right, dueY - 5);
  pdf.setTextColor(20, 83, 45);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("TOTAL DUE", right - 64, dueY);
  pdf.text(money(data.gst?.grand ?? total + addonsTotal), right, dueY, { align: "right" });
  if (data.receivedInr != null && data.balanceDueInr != null && data.balanceDueInr > 0) {
    dueY += 8;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    pdf.text("Received", right - 64, dueY);
    pdf.text(money(data.receivedInr), right, dueY, { align: "right" });
    dueY += 6;
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(180, 83, 9);
    pdf.text("Balance due", right - 64, dueY);
    pdf.text(money(data.balanceDueInr), right, dueY, { align: "right" });
  }

  const footTop = Math.min(dueY + 16, 228);
  const bankLines = [
    data.accountHolder ? `A/c holder: ${sanitizeInvoicePdfText(data.accountHolder)}` : "",
    data.bankName ? `Bank: ${sanitizeInvoicePdfText(data.bankName)}` : "",
    data.accountNumber ? `A/c no: ${sanitizeInvoicePdfText(data.accountNumber)}` : "",
    data.ifsc ? `IFSC: ${sanitizeInvoicePdfText(data.ifsc)}` : "",
    data.upi ? `UPI: ${sanitizeInvoicePdfText(data.upi)}` : "",
    data.gst ? `GSTIN: ${sanitizeInvoicePdfText(data.gst.sellerGstin)}` : "",
  ].filter(Boolean);

  if (bankLines.length) {
    pdf.setTextColor(100, 116, 139);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text("ACCOUNT DETAILS", left, footTop);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(51, 65, 85);
    pdf.setFontSize(9);
    bankLines.forEach((line, index) => {
      pdf.text(line, left, footTop + 6 + index * 4.4);
    });
  }

  pdf.setTextColor(23, 32, 51);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text(ownerName, right, footTop + 22, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(100, 116, 139);
  pdf.setFontSize(8);
  pdf.text("Authorised signatory", right, footTop + 28, { align: "right" });
  pdf.setTextColor(148, 163, 184);
  pdf.setFontSize(8);
  pdf.text("Stamp", right, footTop + 38, { align: "right" });

  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("Thank you for your business.", pageWidth / 2, 275, { align: "center" });
  pdf.setFontSize(7.5);
  pdf.text(
    "Official Farm Mitra invoice | Verify with Poultech Solutions | Do not alter this PDF",
    pageWidth / 2,
    281,
    { align: "center" },
  );
  return pdf;
}

export async function generateInvoicePdf(data: InvoiceData): Promise<string> {
  const logoDataUri = await loadInvoiceLogo();
  return createPdf(data, logoDataUri).output("datauristring");
}

function dataUriToBlob(dataUri: string): Blob {
  const [header, encoded] = dataUri.split(",");
  if (!header || !encoded) throw new Error("The generated invoice PDF is invalid.");
  const mimeType = header.match(/data:([^;]+)/)?.[1] ?? "application/pdf";
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new Blob([bytes], { type: mimeType });
}

export async function openInvoicePdf(invoice: InvoiceRecord): Promise<void> {
  if (!invoice.pdfUri) throw new Error("The saved invoice PDF could not be found.");
  const preview = window.open("about:blank", "_blank");
  if (!preview) throw new Error("Allow pop-ups to open the invoice PDF.");
  const objectUrl = URL.createObjectURL(dataUriToBlob(invoice.pdfUri));
  preview.location.href = objectUrl;
}

export async function shareInvoicePdf(invoice: InvoiceRecord): Promise<void> {
  if (!invoice.pdfUri) throw new Error("The saved invoice PDF could not be found.");
  const blob = dataUriToBlob(invoice.pdfUri);
  const file = new File([blob], `${invoice.invoiceNumber}.pdf`, {
    type: "application/pdf",
  });

  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: `Invoice ${invoice.invoiceNumber}` });
    return;
  }

  const url = URL.createObjectURL(blob);
  const download = document.createElement("a");
  download.href = url;
  download.download = `${invoice.invoiceNumber}.pdf`;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function invoiceShareText(invoice: InvoiceRecord): string {
  return `Invoice ${invoice.invoiceNumber}\n${invoice.customerName}\n${invoice.invoiceDate}\nTotal Rs.${invoice.total.toFixed(2)}\n${invoice.businessName || invoice.sellerName}`;
}

export async function shareInvoiceOnWhatsApp(invoice: InvoiceRecord): Promise<void> {
  if (!invoice.pdfUri) throw new Error("The saved invoice PDF could not be found.");
  const message = invoiceShareText(invoice);
  const blob = dataUriToBlob(invoice.pdfUri);
  const file = new File([blob], `${invoice.invoiceNumber}.pdf`, { type: "application/pdf" });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: `Invoice ${invoice.invoiceNumber}`, text: message });
    return;
  }
  const download = document.createElement("a");
  download.href = URL.createObjectURL(blob);
  download.download = `${invoice.invoiceNumber}.pdf`;
  download.click();
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
}

export async function shareInvoiceByEmail(invoice: InvoiceRecord): Promise<void> {
  const message = invoiceShareText(invoice);
  const subject = encodeURIComponent(`Invoice ${invoice.invoiceNumber}`);
  const body = encodeURIComponent(`${message}\n\nThe invoice PDF downloads with this message. Attach it to the email.`);
  if (invoice.pdfUri) {
    const blob = dataUriToBlob(invoice.pdfUri);
    const download = document.createElement("a");
    download.href = URL.createObjectURL(blob);
    download.download = `${invoice.invoiceNumber}.pdf`;
    download.click();
  }
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
}
