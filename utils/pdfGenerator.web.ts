import { jsPDF } from "jspdf";
import type { InvoiceRecord } from "../services/invoiceStorage";
import type { InvoiceData } from "./invoiceTypes";
import { loadInvoiceLogo } from "./invoiceLogo";

export type { InvoiceData, InvoiceItem } from "./invoiceTypes";

/** Upright brand watermark (logo + name) — no diagonal cross text. */
function drawWatermark(pdf: jsPDF, logoDataUri: string, businessName: string) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const logoSize = 28;
  const centerX = pageWidth / 2;
  const centerY = pageHeight / 2 - 8;

  pdf.saveGraphicsState();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const GState = (pdf as any).GState as new (opts: { opacity: number }) => unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (pdf as any).setGState(new GState({ opacity: 0.12 }));
  pdf.addImage(logoDataUri, "PNG", centerX - logoSize / 2, centerY - logoSize / 2 - 10, logoSize, logoSize);
  pdf.setTextColor(11, 42, 91);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(businessName, centerX, centerY + logoSize / 2 + 2, { align: "center" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 139);
  pdf.text("Farm invoice", centerX, centerY + logoSize / 2 + 8, { align: "center" });
  pdf.restoreGraphicsState();
}

function createPdf(data: InvoiceData, logoDataUri: string) {
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const left = 18;
  const right = pageWidth - 18;
  // Helvetica has no ₹ glyph — use Rs. so amounts always print cleanly.
  const currency = data.currency ?? "Rs.";
  const money = (value: number) => `${currency} ${value.toFixed(2)}`;
  const total = data.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );
  const businessName = (data.businessName?.trim() || data.sellerName).trim();
  const ownerName = data.sellerName.trim();
  const showOwnerUnderBrand = ownerName.length > 0 && ownerName.toLowerCase() !== businessName.toLowerCase();

  drawWatermark(pdf, logoDataUri, businessName);

  pdf.setFillColor(20, 83, 45);
  pdf.rect(0, 0, pageWidth, 7, "F");
  pdf.addImage(logoDataUri, "PNG", left, 12, 16, 16);
  pdf.setTextColor(11, 42, 91);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(businessName, left + 21, 20);
  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("Farm invoice", left + 21, 25);
  pdf.setTextColor(23, 32, 51);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  let contactY = 36;
  if (showOwnerUnderBrand) {
    pdf.text(ownerName, left, contactY);
    contactY += 5;
  }
  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  if (data.sellerPhone) {
    pdf.text(data.sellerPhone, left, contactY);
    contactY += 4;
  }
  if (data.sellerEmail) pdf.text(data.sellerEmail, left, contactY);

  pdf.setTextColor(20, 83, 45);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(23);
  pdf.text("INVOICE", right, 24, { align: "right" });
  pdf.setTextColor(71, 85, 105);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(data.invoiceNumber, right, 31, { align: "right" });
  pdf.text(`Date: ${data.invoiceDate}`, right, 37, { align: "right" });
  pdf.setDrawColor(20, 83, 45);
  pdf.setLineWidth(0.7);
  pdf.line(left, 54, right, 54);

  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text("BILL FROM", left, 65);
  pdf.text("BILL TO", pageWidth / 2, 65);
  pdf.setTextColor(23, 32, 51);
  pdf.setFontSize(11);
  pdf.text(businessName, left, 72);
  pdf.setFont("helvetica", "bold");
  pdf.text(data.customerName, pageWidth / 2, 72);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  let toY = 77;
  if (data.partyAddress) {
    const partyLines = pdf.splitTextToSize(data.partyAddress, 80) as string[];
    pdf.text(partyLines, pageWidth / 2, toY);
    toY += partyLines.length * 4;
  }
  if (data.partyContact) pdf.text(data.partyContact, pageWidth / 2, toY);
  let fromY = 77;
  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  if (data.sellerShed) {
    pdf.text(data.sellerShed, left, fromY);
    fromY += 4;
  }
  if (showOwnerUnderBrand) {
    pdf.text(ownerName, left, fromY);
    fromY += 4;
  }
  if (data.sellerAddress) {
    const addressLines = pdf.splitTextToSize(data.sellerAddress, 80) as string[];
    pdf.text(addressLines, left, fromY);
    fromY += addressLines.length * 4;
  }
  const tableTop = Math.max(96, fromY + 8);
  const columns = [left, left + 10, left + 101, left + 124, left + 155, right];
  pdf.setFillColor(241, 245, 249);
  pdf.rect(left, tableTop, right - left, 10, "F");
  pdf.setTextColor(51, 65, 85);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text("#", columns[1], tableTop + 6.5, { align: "center" });
  pdf.text("DESCRIPTION", columns[1] + 8, tableTop + 6.5);
  pdf.text("QTY", columns[3], tableTop + 6.5, { align: "right" });
  pdf.text("UNIT PRICE", columns[4], tableTop + 6.5, { align: "right" });
  pdf.text("AMOUNT", columns[5], tableTop + 6.5, { align: "right" });

  let rowY = tableTop + 10;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  data.items.forEach((item, index) => {
    const descriptionLines = pdf.splitTextToSize(item.description, 85) as string[];
    const rowHeight = Math.max(12, descriptionLines.length * 4.5 + 6);
    pdf.setTextColor(23, 32, 51);
    pdf.text(String(index + 1), columns[1], rowY + 7, { align: "center" });
    pdf.text(descriptionLines, columns[1] + 8, rowY + 7);
    pdf.text(String(item.quantity), columns[3], rowY + 7, { align: "right" });
    pdf.text(money(item.unitPrice), columns[4], rowY + 7, { align: "right" });
    pdf.text(money(item.quantity * item.unitPrice), columns[5], rowY + 7, { align: "right" });
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.25);
    pdf.line(left, rowY + rowHeight, right, rowY + rowHeight);
    rowY += rowHeight;
  });

  const totalTop = rowY + 12;
  pdf.setTextColor(71, 85, 105);
  pdf.setFontSize(10);
  pdf.text("Subtotal", right - 64, totalTop);
  pdf.text(money(data.gst?.taxable ?? total), right, totalTop, { align: "right" });
  let dueY = totalTop + 13;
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
    dueY = totalTop + 28;
  }
  pdf.setDrawColor(20, 83, 45);
  pdf.setLineWidth(0.6);
  pdf.line(right - 78, dueY - 6, right, dueY - 6);
  pdf.setTextColor(20, 83, 45);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("TOTAL DUE", right - 64, dueY);
  pdf.text(money(data.gst?.grand ?? total), right, dueY, { align: "right" });

  const boxTop = Math.min(dueY + 12, 214);
  const boxW = (right - left - 8) / 3;
  const boxes = [
    {
      title: "FARM",
      lines: [businessName, data.sellerShed, ownerName, data.sellerAddress, data.sellerPhone].filter(
        (line): line is string => Boolean(line),
      ),
    },
    {
      title: "ACCOUNT DETAILS",
      lines: [businessName, data.sellerShed, data.sellerAddress, data.sellerPhone, data.gst ? `GSTIN ${data.gst.sellerGstin}` : ""].filter(
        (line): line is string => Boolean(line),
      ),
    },
    {
      title: "STAMP AND SIGN",
      lines: ["", "", ownerName || businessName, "Authorised signatory"],
    },
  ];
  pdf.setDrawColor(20, 83, 45);
  pdf.setLineWidth(0.4);
  boxes.forEach((box, index) => {
    const x = left + index * (boxW + 4);
    pdf.rect(x, boxTop, boxW, 42);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(20, 83, 45);
    pdf.text(box.title, x + 3, boxTop + 5);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(51, 65, 85);
    pdf.setFontSize(7);
    const wrapped = pdf.splitTextToSize(box.lines.join("\n"), boxW - 6) as string[];
    pdf.text(wrapped.slice(0, 5), x + 3, boxTop + 10);
  });

  pdf.setTextColor(100, 116, 139);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("Thank you for your business.", pageWidth / 2, 268, { align: "center" });
  pdf.setFontSize(7.5);
  pdf.text(
    "Official Farm Mitra invoice · Verify with Poultech Solutions · Do not alter this PDF",
    pageWidth / 2,
    275,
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
  return `Invoice ${invoice.invoiceNumber}\n${invoice.customerName}\n${invoice.invoiceDate}\nTotal ₹${invoice.total.toFixed(2)}\n${invoice.businessName || invoice.sellerName}`;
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
