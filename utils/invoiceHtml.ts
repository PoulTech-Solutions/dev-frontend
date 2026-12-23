import type { InvoiceData } from "./invoiceTypes";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export function createInvoiceHtml(data: InvoiceData, logoDataUri: string): string {
  const currency = escapeHtml(data.currency ?? "₹");
  const money = (value: number) => `${currency}${value.toFixed(2)}`;
  const rows = data.items
    .map(
      (item, index) => `<tr>
        <td class="col-num">${index + 1}</td>
        <td class="col-item">${escapeHtml(item.description)}</td>
        <td class="col-qty">${item.quantity}</td>
        <td class="col-amt">${money(item.unitPrice)}</td>
        <td class="col-amt">${money(item.quantity * item.unitPrice)}</td>
      </tr>`,
    )
    .join("");
  const total = data.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const hamali = data.hamaliInr ?? 0;
  const transport = data.transportInr ?? 0;
  const addonsTotal = hamali + transport;
  const priorRows = (data.priorIncludes ?? [])
    .map(
      (ref) =>
        `<tr><td class="col-num"></td><td class="col-item">Prior balance — ${escapeHtml(ref.invoiceNo)}</td><td class="col-qty"></td><td class="col-amt"></td><td class="col-amt">${money(ref.amountInr)}</td></tr>`,
    )
    .join("");
  const includedPriorOnly =
    !priorRows && (data.includedPriorInr ?? 0) > 0
      ? `<tr><td class="col-num"></td><td class="col-item">Prior balance (this farm)</td><td class="col-qty"></td><td class="col-amt"></td><td class="col-amt">${money(data.includedPriorInr!)}</td></tr>`
      : "";
  const addonRows =
    hamali > 0 || transport > 0 || priorRows || includedPriorOnly
      ? [
          priorRows || includedPriorOnly,
          hamali > 0 ? `<tr><td class="col-num"></td><td class="col-item">Hamali</td><td class="col-qty"></td><td class="col-amt"></td><td class="col-amt">${money(hamali)}</td></tr>` : "",
          transport > 0 ? `<tr><td class="col-num"></td><td class="col-item">Transport</td><td class="col-qty"></td><td class="col-amt"></td><td class="col-amt">${money(transport)}</td></tr>` : "",
        ].join("")
      : "";
  const businessName = (data.businessName?.trim() || data.sellerName).trim();
  const ownerName = data.sellerName.trim();
  const sellerContact = [data.sellerPhone, data.sellerEmail]
    .filter((value): value is string => Boolean(value))
    .map(escapeHtml)
    .join(" · ");
  const bankLines = [
    data.accountHolder ? `A/c holder: ${escapeHtml(data.accountHolder)}` : "",
    data.bankName ? `Bank: ${escapeHtml(data.bankName)}` : "",
    data.accountNumber ? `A/c no: ${escapeHtml(data.accountNumber)}` : "",
    data.ifsc ? `IFSC: ${escapeHtml(data.ifsc)}` : "",
    data.upi ? `UPI: ${escapeHtml(data.upi)}` : "",
    data.gst ? `GSTIN: ${escapeHtml(data.gst.sellerGstin)}` : "",
  ].filter(Boolean);

  const phoneIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" stroke="#64748b" stroke-width="2"/><circle cx="12" cy="18" r="1" fill="#64748b"/></svg>`;
  const pinIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" stroke="#64748b" stroke-width="2"/><circle cx="12" cy="10" r="2.2" fill="#64748b"/></svg>`;

  return `<!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Invoice ${escapeHtml(data.invoiceNumber)}</title>
        <style>
          * { box-sizing: border-box; }
          body { margin: 0; padding: 40px; color: #172033; font: 13px Arial, Helvetica, sans-serif; position: relative; }
          .invoice { max-width: 780px; margin: 0 auto; position: relative; z-index: 1; }
          .watermark {
            position: fixed;
            top: 48%;
            left: 50%;
            transform: translate(-50%, -50%);
            opacity: 0.05;
            pointer-events: none;
            z-index: 0;
          }
          .watermark img { width: 120px; height: 120px; object-fit: contain; }
          .top { display: flex; justify-content: space-between; gap: 24px; padding-bottom: 18px; border-bottom: 2px solid #14532d; }
          .brand-row { display: flex; align-items: flex-start; gap: 12px; }
          .brand-logo { width: 52px; height: 52px; object-fit: contain; border-radius: 8px; }
          .brand { color: #0b2a5b; font-size: 20px; font-weight: 700; }
          .muted { color: #64748b; line-height: 1.45; font-size: 12px; }
          .invoice-label { color: #14532d; font-size: 26px; font-weight: 700; letter-spacing: 1px; }
          .meta { margin-top: 20px; display: flex; justify-content: space-between; gap: 40px; }
          .meta h2 { margin: 0 0 8px; color: #64748b; font-size: 10px; letter-spacing: .8px; text-transform: uppercase; }
          .meta strong { display: block; margin-bottom: 10px; font-size: 14px; color: #172033; }
          .party-line { display: flex; align-items: flex-start; gap: 8px; color: #64748b; font-size: 12px; line-height: 1.5; margin-top: 8px; }
          .party-line svg { flex-shrink: 0; margin-top: 2px; }
          table { width: 100%; margin-top: 28px; border-collapse: collapse; table-layout: fixed; }
          th { padding: 10px 8px; background: #f1f5f9; color: #334155; font-size: 10px; text-align: left; text-transform: uppercase; }
          td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; font-family: Arial, Helvetica, sans-serif; }
          .col-num { width: 36px; text-align: center; }
          .col-item { width: auto; }
          .col-qty { width: 56px; text-align: center; }
          .col-amt { width: 96px; text-align: right; white-space: nowrap; }
          .totals { width: 260px; margin: 18px 0 0 auto; }
          .totals div { display: flex; justify-content: space-between; padding: 6px 0; }
          .grand { margin-top: 6px; padding-top: 12px !important; border-top: 2px solid #14532d; color: #14532d; font-size: 16px; font-weight: 700; }
          .bottom { margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; }
          .account { max-width: 320px; }
          .account h3 { margin: 0 0 8px; color: #64748b; font-size: 10px; letter-spacing: .6px; text-transform: uppercase; }
          .account .line { color: #334155; font-size: 12px; line-height: 1.5; }
          .sign { text-align: right; min-width: 180px; }
          .sign .name { margin-top: 28px; color: #172033; font-size: 14px; font-weight: 700; }
          .sign .role { color: #64748b; font-size: 11px; margin-top: 4px; }
          .sign .stamp { color: #94a3b8; font-size: 10px; margin-top: 18px; }
          .thanks { margin-top: 28px; padding-top: 14px; border-top: 1px solid #e2e8f0; color: #64748b; text-align: center; font-size: 12px; }
          @media print { body { padding: 20px; } }
        </style>
      </head>
      <body>
        <div class="watermark" aria-hidden="true">
          <img src="${logoDataUri}" alt="" />
        </div>
        <main class="invoice">
          <header class="top">
            <div>
              <div class="brand-row">
                <img class="brand-logo" src="${logoDataUri}" alt="${escapeHtml(businessName)} logo" />
                <div>
                  <div class="brand">${escapeHtml(businessName)}</div>
                  ${data.sellerShed ? `<div class="muted">${escapeHtml(data.sellerShed)}</div>` : ""}
                  ${data.sellerAddress ? `<div class="muted">${escapeHtml(data.sellerAddress)}</div>` : ""}
                  ${sellerContact ? `<div class="muted">${sellerContact}</div>` : ""}
                </div>
              </div>
            </div>
            <div style="text-align:right">
              <div class="invoice-label">INVOICE</div>
              <div class="muted">${escapeHtml(data.invoiceNumber)}</div>
              <div class="muted">Date: ${escapeHtml(data.invoiceDate)}</div>
            </div>
          </header>
          <section class="meta">
            <div>
              <h2>Bill From</h2>
              <strong>${escapeHtml(ownerName || businessName)}</strong>
            </div>
            <div>
              <h2>Bill To</h2>
              <strong>${escapeHtml(data.customerName)}</strong>
              ${
                data.customerCode
                  ? `<div class="muted">Customer ID: ${escapeHtml(data.customerCode)}</div>`
                  : ""
              }
              ${
                data.partyAddress
                  ? `<div class="party-line">${pinIcon}<span>${escapeHtml(data.partyAddress)}</span></div>`
                  : ""
              }
              ${
                data.partyContact
                  ? `<div class="party-line">${phoneIcon}<span>${escapeHtml(data.partyContact)}</span></div>`
                  : ""
              }
            </div>
          </section>
          <table>
            <thead>
              <tr>
                <th class="col-num">#</th>
                <th class="col-item">Item</th>
                <th class="col-qty">Qty</th>
                <th class="col-amt">Unit price</th>
                <th class="col-amt">Amount</th>
              </tr>
            </thead>
            <tbody>${rows}${addonRows}</tbody>
          </table>
          <section class="totals">
            <div><span>Subtotal</span><strong>${money(data.gst?.taxable ?? total)}</strong></div>
            ${
              data.gst
                ? `<div><span>CGST</span><strong>${money(data.gst.cgst)}</strong></div>
            <div><span>SGST</span><strong>${money(data.gst.sgst)}</strong></div>
            <div><span>IGST</span><strong>${money(data.gst.igst)}</strong></div>
            <div><span>GST ${data.gst.ratePct}%</span><strong>${money(data.gst.totalTax)}</strong></div>`
                : ""
            }
            <div class="grand"><span>Total due</span><span>${money(data.gst?.grand ?? total + addonsTotal)}</span></div>
            ${
              data.balanceDueInr != null && data.balanceDueInr > 0
                ? `<div><span>Received</span><strong>${money(data.receivedInr ?? 0)}</strong></div>
            <div><span>Balance due</span><strong>${money(data.balanceDueInr)}</strong></div>`
                : ""
            }
          </section>
          <section class="bottom">
            ${
              bankLines.length
                ? `<div class="account"><h3>Account details</h3>${bankLines
                    .map((line) => `<div class="line">${line}</div>`)
                    .join("")}</div>`
                : ""
            }
            <div class="sign">
              <div class="name">${escapeHtml(ownerName || businessName)}</div>
              <div class="role">Authorised signatory</div>
              <div class="stamp">Stamp</div>
            </div>
          </section>
          <footer class="thanks">
            Thank you for your business.<br />
            <span style="font-size:11px">Official Farm Mitra invoice · Verify with Poultech Solutions · Do not alter this PDF</span>
          </footer>
        </main>
      </body>
    </html>`;
}
