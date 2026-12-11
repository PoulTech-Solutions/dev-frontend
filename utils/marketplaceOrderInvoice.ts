import * as FileSystem from "expo-file-system/legacy";
import * as Linking from "expo-linking";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

export type MarketplaceInvoiceLine = {
  name: string;
  category: string;
  unit: string;
  quantity: number;
  lineTotal: number;
};

export type MarketplaceInvoiceInput = {
  orderId: string;
  createdAt: string;
  status: string;
  phone: string;
  deliveryNote?: string;
  paymentMethod?: string;
  paymentId?: string;
  subtotal: number;
  tax: number;
  total: number;
  items: MarketplaceInvoiceLine[];
  buyerName?: string;
};

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(value: number): string {
  return `INR ${value.toFixed(2)}`;
}

export function createMarketplaceOrderInvoiceHtml(input: MarketplaceInvoiceInput): string {
  const rows = input.items
    .map(
      (item) => `
      <tr>
        <td>${esc(item.name)}</td>
        <td>${esc(item.category)} / ${esc(item.unit)}</td>
        <td style="text-align:right">${item.quantity}</td>
        <td style="text-align:right">${money(item.lineTotal)}</td>
      </tr>`,
    )
    .join("");

  const payment =
    input.paymentMethod === "cod"
      ? "Cash on delivery"
      : (input.paymentMethod || "—").toUpperCase();

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Marketplace invoice ${esc(input.orderId.slice(0, 8))}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #0b2a5b; }
    .muted { color: #64748b; }
    .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-top: 14px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; text-align: left; }
    th { color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .totals td { border: none; padding: 4px 6px; }
    .totals .label { color: #64748b; }
    .totals .value { text-align: right; font-weight: 700; }
    .badge { display: inline-block; background: #dcfce7; color: #166534; padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
  </style>
</head>
<body>
  <h1>PoulTech Marketplace Invoice</h1>
  <div class="muted">Order ${esc(input.orderId.slice(0, 8))} · ${esc(new Date(input.createdAt).toLocaleString())}</div>
  <div style="margin-top:8px"><span class="badge">${esc(input.status)}</span></div>

  <div class="box">
    <div><strong>Buyer phone:</strong> ${esc(input.phone || "—")}</div>
    ${input.buyerName ? `<div><strong>Buyer:</strong> ${esc(input.buyerName)}</div>` : ""}
    <div><strong>Payment:</strong> ${esc(payment)}${input.paymentId ? ` · ${esc(input.paymentId)}` : ""}</div>
    ${input.deliveryNote ? `<div><strong>Delivery note:</strong> ${esc(input.deliveryNote)}</div>` : ""}
  </div>

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th>Category / unit</th>
        <th style="text-align:right">Qty</th>
        <th style="text-align:right">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <table class="totals" style="margin-top:16px; width: 280px; margin-left: auto;">
    <tr><td class="label">Subtotal</td><td class="value">${money(input.subtotal)}</td></tr>
    <tr><td class="label">GST</td><td class="value">${money(input.tax)}</td></tr>
    <tr><td class="label">Total</td><td class="value">${money(input.total)}</td></tr>
  </table>

  <p class="muted" style="margin-top:22px">
    This invoice is issued after order delivery. For cash on delivery orders, payment is collected on delivery.
  </p>
</body>
</html>`;
}

export async function generateMarketplaceOrderInvoicePdf(input: MarketplaceInvoiceInput): Promise<string> {
  const html = createMarketplaceOrderInvoiceHtml(input);
  const { uri } = await Print.printToFileAsync({ html });
  if (Platform.OS === "web") return uri;

  const directory = FileSystem.documentDirectory;
  if (!directory) return uri;
  const targetDir = `${directory}marketplace-invoices/`;
  await FileSystem.makeDirectoryAsync(targetDir, { intermediates: true });
  const destination = `${targetDir}order-${input.orderId.slice(0, 8)}-${Date.now()}.pdf`;
  const existing = await FileSystem.getInfoAsync(destination);
  if (existing.exists) await FileSystem.deleteAsync(destination);
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
}

export async function shareMarketplaceOrderInvoice(uri: string, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    await Linking.openURL(uri);
    return;
  }
  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
    dialogTitle: title,
  });
}
