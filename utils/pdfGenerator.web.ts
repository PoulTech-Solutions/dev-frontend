import { jsPDF } from "jspdf";
import type { InvoiceRecord } from "../services/invoiceStorage";
import { sanitizeInvoicePdfText } from "./invoiceBankRemarks";
import { paymentStatus, payModeLabel, statusLabel } from "./billTransactions";
import { amountInWordsInr, formatInr } from "./invoiceFormat";
import type { InvoiceData } from "./invoiceTypes";
import { loadInvoiceFooterImage } from "./invoiceLogo";

export type { InvoiceData, InvoiceItem } from "./invoiceTypes";

/** Poultech banner (logo + services) printed at the foot of the invoice. Width ÷ height = 1200 ÷ 414. */
const FOOTER_BANNER_RATIO = 1200 / 414;
const FOOTER_BANNER_WIDTH_MM = 92;

const PAGE_LEFT = 12;
const PAGE_RIGHT = 198;
const PAGE_TOP = 10;
const PAGE_BOTTOM = 287;
/** Space kept free at the bottom of the last page for the thank-you line and the banner. */
const FOOTER_TOP = 248;

type Rgb = [number, number, number];
const INK: Rgb = [23, 32, 51];
const MUTED: Rgb = [100, 116, 139];
const LINE: Rgb = [148, 163, 184];
const BRAND: Rgb = [20, 83, 45];
const HEAD_FILL: Rgb = [241, 245, 249];

type Column = { key: "sr" | "item" | "hsn" | "qty" | "rate" | "amount"; label: string; width: number; align: "left" | "center" | "right" };

function setText(pdf: jsPDF, color: Rgb, size: number, style: "normal" | "bold" = "normal") {
  pdf.setTextColor(color[0], color[1], color[2]);
  pdf.setFontSize(size);
  pdf.setFont("helvetica", style);
}

function setLine(pdf: jsPDF, color: Rgb = LINE, width = 0.25) {
  pdf.setDrawColor(color[0], color[1], color[2]);
  pdf.setLineWidth(width);
}

function textAt(pdf: jsPDF, text: string | string[], x: number, y: number, align: "left" | "center" | "right" = "left") {
  pdf.text(text, x, y, { align });
}

/**
 * Standard Indian invoice layout (tax invoice when GST applies): boxed header with seller and
 * invoice details, buyer block, bordered item table, tax summary, amount in words, bank details,
 * declaration and signatory, then the Poultech banner at the foot.
 */
function createPdf(data: InvoiceData, footerImageDataUri: string) {
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const left = PAGE_LEFT;
  const right = PAGE_RIGHT;
  const mid = (left + right) / 2;
  const width = right - left;
  const currency = data.currency ?? "Rs.";
  const money = (value: number) => formatInr(value);
  const gst = data.gst;
  const itemsTotal = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const hamali = data.hamaliInr ?? 0;
  const transport = data.transportInr ?? 0;
  const grandTotal = gst?.grand ?? itemsTotal + hamali + transport;
  const businessName = sanitizeInvoicePdfText(data.businessName?.trim() || data.sellerName);
  const ownerName = sanitizeInvoicePdfText(data.sellerName.trim() || businessName);
  const title = gst ? "TAX INVOICE" : "INVOICE";

  // ---- Title bar -------------------------------------------------------------------------
  pdf.setFillColor(BRAND[0], BRAND[1], BRAND[2]);
  pdf.rect(0, 0, 210, 4, "F");
  setText(pdf, BRAND, 15, "bold");
  textAt(pdf, title, mid, PAGE_TOP + 7, "center");
  setText(pdf, MUTED, 7.5);
  textAt(pdf, "Original for recipient", right, PAGE_TOP + 7, "right");
  if (data.voided) {
    setText(pdf, [185, 28, 28], 11, "bold");
    textAt(pdf, "CANCELLED", left, PAGE_TOP + 7);
  }

  const boxTop = PAGE_TOP + 11;
  setLine(pdf, LINE, 0.3);

  // ---- Seller (left) / invoice details (right) -------------------------------------------
  let sellerY = boxTop + 5;
  setText(pdf, MUTED, 7.5, "bold");
  textAt(pdf, "FARM (SELLER)", left + 3, sellerY);
  sellerY += 5.5;
  setText(pdf, [11, 42, 91], 12, "bold");
  const nameLines = pdf.splitTextToSize(businessName, mid - left - 6) as string[];
  textAt(pdf, nameLines, left + 3, sellerY);
  sellerY += nameLines.length * 5;
  setText(pdf, INK, 8);
  const sellerLines: string[] = [];
  if (data.sellerShed) sellerLines.push(`Shed: ${sanitizeInvoicePdfText(data.sellerShed)} (of ${businessName} farm)`);
  if (ownerName && ownerName !== businessName) sellerLines.push(`Proprietor: ${ownerName}`);
  if (data.sellerAddress) {
    sellerLines.push(...(pdf.splitTextToSize(sanitizeInvoicePdfText(data.sellerAddress), mid - left - 6) as string[]));
  }
  if (data.sellerPhone) sellerLines.push(`Phone: ${sanitizeInvoicePdfText(data.sellerPhone)}`);
  if (data.sellerEmail) sellerLines.push(`Email: ${sanitizeInvoicePdfText(data.sellerEmail)}`);
  sellerLines.forEach((line) => {
    textAt(pdf, line, left + 3, sellerY);
    sellerY += 4;
  });
  if (gst?.sellerGstin) {
    setText(pdf, INK, 8, "bold");
    textAt(pdf, `GSTIN: ${sanitizeInvoicePdfText(gst.sellerGstin)}`, left + 3, sellerY);
    sellerY += 4;
  }

  const details: Array<[string, string]> = [
    ["Invoice No.", sanitizeInvoicePdfText(data.invoiceNumber)],
    ["Invoice Date", sanitizeInvoicePdfText(data.invoiceDate)],
  ];
  const payMode = data.payMode ? payModeLabel(data.payMode) || data.payMode : "";
  if (payMode) details.push(["Payment Mode", sanitizeInvoicePdfText(payMode)]);
  if (data.receivedInr != null && !data.voided) {
    details.push(["Payment Status", statusLabel(paymentStatus(grandTotal, data.receivedInr))]);
  }
  if (gst) {
    details.push(["Place of Supply", sanitizeInvoicePdfText(gst.placeOfSupply || "-")]);
    details.push(["Reverse Charge", "No"]);
  }
  let detailY = boxTop + 6;
  details.forEach(([label, value]) => {
    setText(pdf, MUTED, 8);
    textAt(pdf, label, mid + 3, detailY);
    setText(pdf, INK, 8.5, "bold");
    textAt(pdf, value, right - 3, detailY, "right");
    detailY += 5;
  });

  const headerBottom = Math.max(sellerY, detailY) + 1;
  pdf.rect(left, boxTop, width, headerBottom - boxTop);
  pdf.line(mid, boxTop, mid, headerBottom);

  // ---- Buyer ---------------------------------------------------------------------------------
  const buyerTop = headerBottom;
  let buyerY = buyerTop + 5;
  setText(pdf, MUTED, 7.5, "bold");
  textAt(pdf, "BILL TO", left + 3, buyerY);
  buyerY += 5;
  setText(pdf, INK, 10, "bold");
  textAt(pdf, sanitizeInvoicePdfText(data.customerName), left + 3, buyerY);
  buyerY += 4.5;
  setText(pdf, INK, 8);
  if (data.partyAddress) {
    const lines = pdf.splitTextToSize(sanitizeInvoicePdfText(data.partyAddress), mid - left - 6) as string[];
    textAt(pdf, lines, left + 3, buyerY);
    buyerY += lines.length * 4;
  }
  if (data.partyContact) {
    textAt(pdf, `Phone: ${sanitizeInvoicePdfText(data.partyContact)}`, left + 3, buyerY);
    buyerY += 4;
  }
  if (gst) {
    setText(pdf, INK, 8, "bold");
    textAt(pdf, `GSTIN: ${gst.buyerGstin ? sanitizeInvoicePdfText(gst.buyerGstin) : "Unregistered"}`, left + 3, buyerY);
    buyerY += 4;
  }

  let shipY = buyerTop + 5;
  setText(pdf, MUTED, 7.5, "bold");
  textAt(pdf, "SUPPLIED FROM", mid + 3, shipY);
  shipY += 5;
  const supplyLines: Array<[string, string]> = [["Farm", businessName]];
  if (data.sellerShed) supplyLines.push(["Shed", sanitizeInvoicePdfText(data.sellerShed)]);
  supplyLines.forEach(([label, value]) => {
    setText(pdf, MUTED, 8);
    textAt(pdf, label, mid + 3, shipY);
    setText(pdf, INK, 8.5, "bold");
    textAt(pdf, value, mid + 16, shipY);
    shipY += 4.5;
  });
  const buyerBottom = Math.max(buyerY, shipY) + 1;
  pdf.rect(left, buyerTop, width, buyerBottom - buyerTop);
  pdf.line(mid, buyerTop, mid, buyerBottom);

  // ---- Item table ------------------------------------------------------------------------------
  const fixed: Column[] = gst
    ? [
        { key: "sr", label: "Sr.", width: 10, align: "center" },
        { key: "item", label: "Description of goods", width: 0, align: "left" },
        { key: "hsn", label: "HSN/SAC", width: 22, align: "center" },
        { key: "qty", label: "Qty", width: 20, align: "right" },
        { key: "rate", label: `Rate (${currency})`, width: 28, align: "right" },
        { key: "amount", label: `Taxable value (${currency})`, width: 34, align: "right" },
      ]
    : [
        { key: "sr", label: "Sr.", width: 10, align: "center" },
        { key: "item", label: "Description of goods", width: 0, align: "left" },
        { key: "qty", label: "Qty", width: 22, align: "right" },
        { key: "rate", label: `Rate (${currency})`, width: 30, align: "right" },
        { key: "amount", label: `Amount (${currency})`, width: 34, align: "right" },
      ];
  const flexible = width - fixed.reduce((sum, column) => sum + column.width, 0);
  const columns = fixed.map((column) => (column.key === "item" ? { ...column, width: flexible } : column));
  const columnX: number[] = [];
  columns.reduce((x, column) => {
    columnX.push(x);
    return x + column.width;
  }, left);
  const cellX = (index: number) => {
    const column = columns[index];
    if (column.align === "right") return columnX[index] + column.width - 2;
    if (column.align === "center") return columnX[index] + column.width / 2;
    return columnX[index] + 2;
  };

  const drawTableHead = (top: number) => {
    pdf.setFillColor(HEAD_FILL[0], HEAD_FILL[1], HEAD_FILL[2]);
    pdf.rect(left, top, width, 8, "FD");
    setText(pdf, [51, 65, 85], 7.5, "bold");
    columns.forEach((column, index) => textAt(pdf, column.label, cellX(index), top + 5.3, column.align));
    return top + 8;
  };
  const drawColumnLines = (top: number, bottom: number) => {
    setLine(pdf, LINE, 0.25);
    columnX.slice(1).forEach((x) => pdf.line(x, top, x, bottom));
    pdf.line(left, top, left, bottom);
    pdf.line(right, top, right, bottom);
  };

  type Row = { cells: Partial<Record<Column["key"], string>>; descriptionLines: string[] };
  const itemColumnIndex = columns.findIndex((column) => column.key === "item");
  const rows: Row[] = data.items.map((item, index) => ({
    cells: {
      sr: String(index + 1),
      hsn: gst?.hsn ? sanitizeInvoicePdfText(gst.hsn) : "-",
      qty: String(item.quantity),
      rate: money(item.unitPrice),
      amount: money(item.quantity * item.unitPrice),
    },
    descriptionLines: pdf.splitTextToSize(sanitizeInvoicePdfText(item.description), columns[itemColumnIndex].width - 4) as string[],
  }));

  let tableTop = buyerBottom + 4;
  let rowY = drawTableHead(tableTop);
  setText(pdf, INK, 8.5);
  rows.forEach((row) => {
    const rowHeight = Math.max(7, row.descriptionLines.length * 4 + 3);
    if (rowY + rowHeight > PAGE_BOTTOM - 12) {
      drawColumnLines(tableTop, rowY);
      pdf.line(left, rowY, right, rowY);
      setText(pdf, MUTED, 7.5);
      textAt(pdf, "Continued on next page", right, rowY + 5, "right");
      pdf.addPage();
      tableTop = PAGE_TOP;
      rowY = drawTableHead(tableTop);
      setText(pdf, INK, 8.5);
    }
    columns.forEach((column, index) => {
      if (column.key === "item") textAt(pdf, row.descriptionLines, cellX(index), rowY + 4.8);
      else textAt(pdf, row.cells[column.key] ?? "", cellX(index), rowY + 4.8, column.align);
    });
    rowY += rowHeight;
  });

  // Room needed under the table for the total row, summary and bank/signatory boxes (the banner sits below FOOTER_TOP).
  const showsBalance = data.receivedInr != null && data.balanceDueInr != null && data.balanceDueInr > 0;
  const summaryRowCount = 1 + (gst ? (gst.igst > 0 ? 1 : 2) : 0) + (hamali > 0 ? 1 : 0) + (transport > 0 ? 1 : 0);
  const previousBalance = data.previousBalanceInr && data.previousBalanceInr > 0 ? data.previousBalanceInr : 0;
  const summaryHeight = 5 + summaryRowCount * 5 + 8 + (showsBalance ? 10 : 0) + (previousBalance ? 15 : 0) + 2;
  const bankLineCount = [data.accountHolder, data.bankName, data.accountNumber, data.ifsc, data.upi].filter(Boolean).length || 1;
  const closeHeight = Math.max(34, 12 + bankLineCount * 4.4 + 14);
  const tableLimit = FOOTER_TOP - 4 - (7 + summaryHeight + closeHeight);
  // The table stretches down to the summary like a printed invoice book.
  let tableBottom = Math.max(rowY, tableLimit);
  if (rowY > tableLimit) {
    drawColumnLines(tableTop, rowY);
    pdf.line(left, rowY, right, rowY);
    pdf.addPage();
    tableTop = PAGE_TOP;
    tableBottom = PAGE_TOP;
  } else {
    drawColumnLines(tableTop, tableBottom);
  }

  // Total quantity row.
  const totalQty = data.items.reduce((sum, item) => sum + item.quantity, 0);
  setLine(pdf, LINE, 0.3);
  pdf.setFillColor(HEAD_FILL[0], HEAD_FILL[1], HEAD_FILL[2]);
  pdf.rect(left, tableBottom, width, 7, "FD");
  setText(pdf, INK, 8.5, "bold");
  textAt(pdf, "Total", cellX(itemColumnIndex), tableBottom + 4.8);
  const qtyIndex = columns.findIndex((column) => column.key === "qty");
  const amountIndex = columns.findIndex((column) => column.key === "amount");
  textAt(pdf, String(Number(totalQty.toFixed(2))), cellX(qtyIndex), tableBottom + 4.8, "right");
  textAt(pdf, money(gst?.taxable ?? itemsTotal), cellX(amountIndex), tableBottom + 4.8, "right");

  // ---- Amount in words (left) / summary (right) -------------------------------------------------
  const summaryTop = tableBottom + 7;
  const summary: Array<[string, number, boolean?]> = [];
  summary.push([gst ? "Taxable value" : "Sub total", gst?.taxable ?? itemsTotal]);
  if (gst) {
    const half = Number((gst.ratePct / 2).toFixed(2));
    if (gst.igst > 0) summary.push([`IGST @ ${gst.ratePct}%`, gst.igst]);
    else {
      summary.push([`CGST @ ${half}%`, gst.cgst]);
      summary.push([`SGST @ ${half}%`, gst.sgst]);
    }
  }
  if (hamali > 0) summary.push(["Hamali (loading)", hamali]);
  if (transport > 0) summary.push(["Transport", transport]);
  const summaryX = mid + 18;
  let summaryY = summaryTop + 5;
  summary.forEach(([label, value]) => {
    setText(pdf, INK, 8.5);
    textAt(pdf, label, summaryX + 2, summaryY);
    textAt(pdf, money(value), right - 2, summaryY, "right");
    summaryY += 5;
  });
  pdf.setFillColor(236, 253, 245);
  pdf.rect(summaryX, summaryY - 3.5, right - summaryX, 8, "F");
  setText(pdf, BRAND, 10, "bold");
  textAt(pdf, `Total (${currency})`, summaryX + 2, summaryY + 1.8);
  textAt(pdf, money(grandTotal), right - 2, summaryY + 1.8, "right");
  summaryY += 8;
  if (showsBalance && data.receivedInr != null && data.balanceDueInr != null) {
    setText(pdf, INK, 8.5);
    textAt(pdf, "Received", summaryX + 2, summaryY + 1);
    textAt(pdf, money(data.receivedInr), right - 2, summaryY + 1, "right");
    summaryY += 5;
    setText(pdf, [180, 83, 9], 8.5, "bold");
    textAt(pdf, "Balance due", summaryX + 2, summaryY + 1);
    textAt(pdf, money(data.balanceDueInr), right - 2, summaryY + 1, "right");
    summaryY += 5;
  }
  if (previousBalance) {
    // Earlier unpaid bills of this customer: shown for information, not part of this bill's amount.
    const thisBillDue = data.voided
      ? 0
      : data.balanceDueInr ?? Math.max(0, grandTotal - (data.receivedInr ?? 0));
    setLine(pdf, [203, 213, 225], 0.2);
    pdf.line(summaryX + 2, summaryY - 1.5, right - 2, summaryY - 1.5);
    setText(pdf, INK, 8.5);
    textAt(pdf, "Previous balance", summaryX + 2, summaryY + 2.5);
    textAt(pdf, money(previousBalance), right - 2, summaryY + 2.5, "right");
    if (data.previousBillNos?.length) {
      setText(pdf, MUTED, 6.5);
      const nos = data.previousBillNos.slice(0, 4).map(sanitizeInvoicePdfText).join(", ");
      textAt(pdf, `(${nos}${data.previousBillNos.length > 4 ? " ..." : ""})`, summaryX + 2, summaryY + 5.6);
    }
    setText(pdf, INK, 9, "bold");
    textAt(pdf, "Total outstanding", summaryX + 2, summaryY + 10.5);
    textAt(pdf, money(thisBillDue + previousBalance), right - 2, summaryY + 10.5, "right");
    summaryY += 15;
  }

  setText(pdf, MUTED, 7.5, "bold");
  textAt(pdf, "AMOUNT IN WORDS", left + 3, summaryTop + 5);
  setText(pdf, INK, 8.5, "bold");
  const words = pdf.splitTextToSize(amountInWordsInr(grandTotal), summaryX - left - 6) as string[];
  textAt(pdf, words, left + 3, summaryTop + 10);
  let wordsBottom = summaryTop + 10 + words.length * 4;
  if (gst) {
    setText(pdf, MUTED, 7.5);
    const taxWords = pdf.splitTextToSize(`Tax amount: ${amountInWordsInr(gst.totalTax)}`, summaryX - left - 6) as string[];
    textAt(pdf, taxWords, left + 3, wordsBottom + 1);
    wordsBottom += taxWords.length * 3.6 + 1;
  }
  const summaryBottom = Math.max(summaryY, wordsBottom) + 2;
  setLine(pdf, LINE, 0.3);
  pdf.rect(left, summaryTop, width, summaryBottom - summaryTop);
  pdf.line(summaryX, summaryTop, summaryX, summaryBottom);

  // ---- Bank details (left) / signatory (right) -------------------------------------------------
  const bankLines = [
    data.accountHolder ? ["A/c holder", sanitizeInvoicePdfText(data.accountHolder)] : null,
    data.bankName ? ["Bank", sanitizeInvoicePdfText(data.bankName)] : null,
    data.accountNumber ? ["A/c no.", sanitizeInvoicePdfText(data.accountNumber)] : null,
    data.ifsc ? ["IFSC", sanitizeInvoicePdfText(data.ifsc)] : null,
    data.upi ? ["UPI", sanitizeInvoicePdfText(data.upi)] : null,
  ].filter((line): line is string[] => Boolean(line));
  const closeTop = summaryBottom;
  const closeBottom = Math.max(closeTop + 34, Math.min(FOOTER_TOP - 4, closeTop + 12 + bankLines.length * 4.4 + 14));
  let bankY = closeTop + 5;
  setText(pdf, MUTED, 7.5, "bold");
  textAt(pdf, "BANK DETAILS", left + 3, bankY);
  bankY += 5;
  if (bankLines.length) {
    bankLines.forEach(([label, value]) => {
      setText(pdf, MUTED, 8);
      textAt(pdf, label, left + 3, bankY);
      setText(pdf, INK, 8, "bold");
      textAt(pdf, value, left + 24, bankY);
      bankY += 4.4;
    });
  } else {
    setText(pdf, MUTED, 8);
    textAt(pdf, "Not added", left + 3, bankY);
    bankY += 4.4;
  }
  setText(pdf, MUTED, 6.8);
  const declaration = pdf.splitTextToSize(
    "Declaration: We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
    mid - left - 6,
  ) as string[];
  textAt(pdf, declaration, left + 3, closeBottom - 2 - (declaration.length - 1) * 3);

  setText(pdf, INK, 8.5, "bold");
  textAt(pdf, `For ${businessName}`, right - 3, closeTop + 6, "right");
  setLine(pdf, [203, 213, 225], 0.2);
  pdf.line(mid + 30, closeBottom - 8, right - 3, closeBottom - 8);
  setText(pdf, MUTED, 8);
  textAt(pdf, "Authorised Signatory", right - 3, closeBottom - 3.5, "right");
  setLine(pdf, LINE, 0.3);
  pdf.rect(left, closeTop, width, closeBottom - closeTop);
  pdf.line(mid, closeTop, mid, closeBottom);

  // ---- Footer: thank you + Poultech banner ---------------------------------------------------------
  const footerTop = Math.max(FOOTER_TOP, closeBottom + 4);
  setText(pdf, MUTED, 8.5);
  textAt(pdf, "Thank you for your business.", mid, footerTop, "center");
  const bannerHeight = FOOTER_BANNER_WIDTH_MM / FOOTER_BANNER_RATIO;
  pdf.addImage(footerImageDataUri, "JPEG", (210 - FOOTER_BANNER_WIDTH_MM) / 2, footerTop + 2, FOOTER_BANNER_WIDTH_MM, bannerHeight);
  setText(pdf, [148, 163, 184], 6.8);
  textAt(
    pdf,
    "This is a computer-generated invoice from Poultech Solution (Farm Mitra). Do not alter this PDF.",
    mid,
    Math.min(PAGE_BOTTOM + 6, footerTop + 2 + bannerHeight + 3.5),
    "center",
  );

  const pageCount = pdf.getNumberOfPages();
  if (pageCount > 1) {
    for (let page = 1; page <= pageCount; page += 1) {
      pdf.setPage(page);
      setText(pdf, MUTED, 7);
      textAt(pdf, `Page ${page} of ${pageCount}`, right, 294, "right");
    }
  }
  return pdf;
}

export async function generateInvoicePdf(data: InvoiceData): Promise<string> {
  const footerImageDataUri = await loadInvoiceFooterImage();
  return createPdf(data, footerImageDataUri).output("datauristring");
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
