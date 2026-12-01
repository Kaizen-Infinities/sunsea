/**
 * Estimate template — matches the exact monospace/plain-text style PDF.
 * Layout: E s t i m a t e header, dashed separators, fixed-width columns.
 * D.No, Op.Balance, To, No., Date, Items, Sub Total, Discount, Grand Total, Closing Balance.
 */
export const generateEstimateHtml = (order: any, company: any): string => {
    // ── helpers ────────────────────────────────────────────────────────────────
    const formatDate = (dateStr: string) => {
        if (!dateStr) return "N/A";
        const d = new Date(dateStr);
        return d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
    };

    /** Format a number with Indian grouping, 2 decimal places */
    const fmt = (n: number | undefined | null) =>
        (n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    /** Right-pad a string to length (truncate if longer) */
    const rpad = (s: string, len: number) => {
        const str = String(s ?? "");
        return str.length >= len ? str.slice(0, len) : str + " ".repeat(len - str.length);
    };

    /** Left-pad (right-align) a string to length */
    const lpad = (s: string, len: number) => {
        const str = String(s ?? "");
        return str.length >= len ? str.slice(0, len) : " ".repeat(len - str.length) + str;
    };

    // ── data ───────────────────────────────────────────────────────────────────
    const customerName = order.customer?.displayName || order.customer?.firmName || "N/A";
    const opBalance    = Number(order.customer?.openingBalance ?? 0);
    const opBalType    = (order.customer?.openingBalanceType as string) || "Cr";

    let subTotal = 0;
    const itemLines: string[] = [];

    (order.items ?? []).forEach((item: any, idx: number) => {
        // Estimated orders store rate in `estimatedRate`; GST orders use `unitPrice`
        const rate      = Number(item.estimatedRate ?? item.unitPrice ?? 0);
        const qty       = Number(item.quantity ?? 0);
        // Use decrypted lineTotal when available, otherwise compute
        const amount    = item.lineTotal != null ? Number(item.lineTotal) : qty * rate;
        subTotal       += amount;

        // columns: sn(4), particulars(35), pcs(6), rate(7), amount(10)
        const sn      = rpad(`${idx + 1}.`, 4);
        const name    = rpad(item.product?.productName || "N/A", 35);
        const qtyStr  = lpad(String(qty), 6);
        const rateStr = lpad(fmt(rate), 7);
        const amtStr  = lpad(fmt(amount), 10);

        itemLines.push(`  ${sn}${name}${qtyStr}  ${rateStr}  ${amtStr}`);
    });

    // For estimated orders: subtotal comes from decrypted a9 (more accurate than recomputing)
    const orderSubTotal = order.subtotal != null ? Number(order.subtotal) : subTotal;
    const usedSubTotal  = orderSubTotal > 0 ? orderSubTotal : subTotal;

    const grandTotal    = order.netAmount != null ? Number(order.netAmount) : usedSubTotal;
    // discount = subtotal - grandTotal (estimated orders have no tax in the estimate view)
    const discountAmt   = Number(order.totalDiscount ?? Math.max(0, usedSubTotal - grandTotal));
    const discountPct   = usedSubTotal > 0 ? (discountAmt / usedSubTotal) * 100 : 0;

    // Reuse usedSubTotal as the displayed sub total
    subTotal = usedSubTotal;
    const closingBal = opBalType === "Cr"
        ? opBalance - grandTotal
        : opBalance + grandTotal;
    const closingType = opBalType; // keep same type label

    // ── date formatted as dd-mm-yyyy ───────────────────────────────────────────
    const dateStr = formatDate(order.orderDate);

    // ── line width ─────────────────────────────────────────────────────────────
    const DASH68 = "-".repeat(68);
    const DASH13 = "-".repeat(13);

    // ── discount line ──────────────────────────────────────────────────────────
    const discountLine = discountAmt > 0
        ? `           Less : DISCOUNT (-)    @   ${lpad(fmt(discountPct), 5)} %   ${lpad(fmt(discountAmt), 10)}`
        : "";

    // ── build rows ─────────────────────────────────────────────────────────────
    const opBalStr      = opBalance > 0 ? `${fmt(opBalance)} ${opBalType}` : "";
    const closingBalStr = opBalance > 0 ? `${fmt(Math.abs(closingBal))} ${closingType}` : "";

    const headerLine    = opBalance > 0
        ? `D. No.   : ${order.id}${" ".repeat(Math.max(1, 38 - String(order.id).length))}Op. Balance :   ${lpad(opBalStr, 14)}`
        : `D. No.   : ${order.id}`;

    const lines = [
        "",
        headerLine,
        DASH68,
        `To :${" ".repeat(24)}No.         : ${order.orderNo}`,
        `${customerName}${" ".repeat(Math.max(1, 28 - customerName.length))}Date        : ${dateStr}`,
        DASH68,
        `${"S.N.".padEnd(4)}  ${"Particulars".padEnd(35)}${"Pcs.".padStart(6)}  ${"Rate".padStart(7)}  ${"Amount".padStart(10)}`,
        DASH68,
        "",
        ...itemLines,
        "",
        `${" ".repeat(47)}${DASH13}`,
        `${" ".repeat(30)}Sub Total      ${lpad(fmt(subTotal), 13)}`,
        ...(discountAmt > 0 ? [discountLine] : []),
        `${" ".repeat(47)}${DASH13}`,
        `${" ".repeat(30)}Grand Total    ${lpad(fmt(grandTotal), 13)}`,
        DASH68,
        opBalance > 0
            ? `No. Of Bundles : 1${" ".repeat(16)}Closing Balance :   ${lpad(closingBalStr, 14)}`
            : `No. Of Bundles : 1`,
    ];

    const body = lines.join("\n");

    const companyBlock = company?.companyName ? `
<div style="text-align:center;margin-bottom:10px;font-size:13px;line-height:1.7;">
  <div style="font-size:16px;font-weight:bold;">${company.companyName}</div>
  ${[company.addressLine1, company.city, company.state, company.zipcode].filter(Boolean).join(", ")}
  ${company.phone ? `<br/>Ph: ${company.phone}` : ""}
  ${company.gstin ? `<br/>GSTIN: ${company.gstin}` : ""}
</div>` : "";

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: "Courier New", Courier, monospace;
    font-size: 13px;
    color: #000;
    background: #fff;
    padding: 32px 36px;
  }
  .page { max-width: 750px; margin: auto; }
  .title {
    text-align: center;
    font-size: 17px;
    letter-spacing: 6px;
    font-weight: bold;
    margin-bottom: 12px;
  }
  pre {
    font-family: "Courier New", Courier, monospace;
    font-size: 13px;
    white-space: pre;
    color: #000;
    line-height: 1.55;
  }
  .grand {
    /* bold the Grand Total line via JS injection below */
  }
</style>
</head>
<body>
<div class="page">
  ${companyBlock}
  <div class="title">E s t i m a t e</div>
  <pre id="body"></pre>
</div>
<script>
  const raw = ${JSON.stringify(body)};
  const el  = document.getElementById("body");
  // Bold the Grand Total line
  const lines = raw.split("\\n").map(l => {
    if (l.includes("Grand Total")) {
      return "<strong>" + l.replace(/</g,"&lt;") + "</strong>";
    }
    return l.replace(/</g,"&lt;");
  });
  el.innerHTML = lines.join("\\n");
</script>
</body>
</html>`;
};


function escapeHtml(val: unknown): string {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function fmtCurrency(n: number): string {
    return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtEstimateDate(d: any): string {
    if (!d) return "—";
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
}

export interface EstimateDisplayItem {
    id: string;
    productName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    amount: number;
    remarks: string;
}

/**
 * Group component-level SalesOrderItems into SalesProduct-level rows
 * (mirroring AllSalesOrderList.tsx's SalesOrderDeliveryEstimate view) while
 * preserving accurate unitPrice & amount totals.
 */
export function buildEstimateDisplayItems(
    orderItems: any[],
    salesProducts: any[] = [],
    itemRemarks: Record<string, string> = {}
): EstimateDisplayItem[] {
    const result: EstimateDisplayItem[] = [];
    const processedIds = new Set<string>();

    const toLineTotal = (oi: any) => {
        const qty = Number(oi.quantity ?? 0);
        const price = Number(oi.unitPrice ?? oi.rate ?? 0);
        return oi.lineTotal != null && Number(oi.lineTotal) > 0
            ? Number(oi.lineTotal)
            : qty * price;
    };

    const groupedBySp = new Map<string, any[]>();
    (orderItems || []).forEach((oi) => {
        const spId = oi.salesProductId != null ? String(oi.salesProductId) : null;
        if (spId) {
            if (!groupedBySp.has(spId)) groupedBySp.set(spId, []);
            groupedBySp.get(spId)!.push(oi);
        }
    });

    groupedBySp.forEach((items, spIdStr) => {
        const sp = salesProducts.find((s) => String(s.id) === spIdStr);
        if (!sp) return;

        const spComps = (sp?.components || []).filter(
            (c: any) => c.componentProduct?.productType === "SALES_PRODUCTION"
        );
        if (spComps.length === 0) return;

        items.forEach((oi) => processedIds.add(String(oi.id ?? oi.productId)));

        const calcQty = Math.max(
            ...items.map((oi) => {
                const spComp = spComps.find(
                    (c: any) => String(c.componentProductId) === String(oi.productId)
                );
                const perUnit = Number(spComp?.quantity || 1);
                return Math.round(Number(oi.quantity || 1) / perUnit);
            }),
            1
        );

        const totalAmt = items.reduce((sum, oi) => sum + toLineTotal(oi), 0);
        const unitPrice = calcQty > 0 ? totalAmt / calcQty : 0;
        const rowId = `sp-${sp.id}`;

        result.push({
            id: rowId,
            productName: sp.salesProductName || sp.salesProductCode || `Product #${sp.id}`,
            quantity: calcQty,
            unit: "Pcs.",
            unitPrice,
            amount: totalAmt,
            remarks: itemRemarks[rowId] ?? items.find((i) => i.remarks)?.remarks ?? "",
        });
    });

    // Fallback for items without salesProductId matching a SalesProduct BOM
    salesProducts.forEach((sp) => {
        const spComps = (sp?.components || []).filter(
            (c: any) => c.componentProduct?.productType === "SALES_PRODUCTION"
        );
        if (spComps.length === 0) return;

        const matchingItems = (orderItems || []).filter(
            (oi) =>
                !processedIds.has(String(oi.id ?? oi.productId)) &&
                !oi.salesProductId &&
                spComps.some((c: any) => String(c.componentProductId) === String(oi.productId))
        );
        if (matchingItems.length === 0) return;

        matchingItems.forEach((oi) => processedIds.add(String(oi.id ?? oi.productId)));

        const calcQty = Math.max(
            ...matchingItems.map((oi) => {
                const spComp = spComps.find(
                    (c: any) => String(c.componentProductId) === String(oi.productId)
                );
                const perUnit = Number(spComp?.quantity || 1);
                return Math.round(Number(oi.quantity || 1) / perUnit);
            }),
            1
        );

        const totalAmt = matchingItems.reduce((sum, oi) => sum + toLineTotal(oi), 0);
        const unitPrice = calcQty > 0 ? totalAmt / calcQty : 0;
        const rowId = `sp-${sp.id}`;

        result.push({
            id: rowId,
            productName: sp.salesProductName || sp.salesProductCode || `Product #${sp.id}`,
            quantity: calcQty,
            unit: "Pcs.",
            unitPrice,
            amount: totalAmt,
            remarks: itemRemarks[rowId] ?? matchingItems.find((i) => i.remarks)?.remarks ?? "",
        });
    });

    // Remaining standalone items
    (orderItems || [])
        .filter((oi) => !processedIds.has(String(oi.id ?? oi.productId)))
        .forEach((oi) => {
            const rowId = String(oi.id ?? oi.productId);
            const qty = Number(oi.quantity ?? 0);
            const unitPrice = Number(oi.unitPrice ?? oi.rate ?? 0);
            const amount = toLineTotal(oi);
            result.push({
                id: rowId,
                productName: oi.product?.productName || `Product #${oi.productId}`,
                quantity: qty,
                unit: oi.unit || "Pcs.",
                unitPrice,
                amount,
                remarks: itemRemarks[rowId] ?? oi.remarks ?? "",
            });
        });

    return result;
}

/**
 * Generates HTML for the Sales Order Estimation Bill PDF matching
 * frontend/src/components/salesOrder/SalesOrderDeliveryEstimate.tsx.
 */
export function generateSalesOrderEstimateHtml(
    order: any,
    _company: any,
    options: {
        showAmount?: boolean;
        salesProducts?: any[];
        itemRemarks?: Record<string, string>;
    } = {}
): string {
    const showAmount = options.showAmount !== false;
    const cust = order?.customer || {};

    const customerName = (cust.displayName || cust.firmName || "—").toUpperCase();

    const customerPhone = (() => {
        if (Array.isArray(cust.mobile) && cust.mobile.length > 0) {
            return cust.mobile[0].number || cust.mobile[0].value || "";
        }
        if (typeof cust.mobile === "string" && cust.mobile) return cust.mobile;
        return cust.phone || order?.mobile || "";
    })();

    const billingAddr =
        (Array.isArray(cust.addresses)
            ? cust.addresses.find((a: any) => a.addressType === "BILLING" || a.isDefault) || cust.addresses[0]
            : null) || {};

    const line1 = cust.billingAddressLine1 || billingAddr.addressLine1 || "";
    const line2 = cust.billingAddressLine2 || billingAddr.addressLine2 || "";
    const addrParts = [line1, line2].filter(Boolean);
    const addrCity = [
        cust.billingCity || billingAddr.city,
        cust.billingState || billingAddr.state,
        cust.billingPincode || billingAddr.pincode,
    ]
        .filter(Boolean)
        .join(", ");

    const orderNo = order?.orderNo || "—";
    const orderDate = fmtEstimateDate(order?.orderDate);

    const items = buildEstimateDisplayItems(
        order?.items || [],
        options.salesProducts || [],
        options.itemRemarks || {}
    );

    const totalPcs = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    const totalAmount = items.reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const notesText = order?.notes || order?.remarks || order?.narration || order?.internalNotes || "";

    const MIN_ROWS = 14;
    const fillerCount = Math.max(0, MIN_ROWS - items.length);

    const metaRows: [string, string][] = [
        ["Order No.", orderNo],
        ["Dated", orderDate],
        ...(order?.dispatchType ? ([["Dispatch", order.dispatchType]] as [string, string][]) : []),
        ...(order?.salesPersonName ? ([["Sales By", order.salesPersonName]] as [string, string][]) : []),
        ...(order?.referenceText ? ([["Ref.", order.referenceText]] as [string, string][]) : []),
    ];

    const colSpanNotes = showAmount ? 7 : 5;

    const itemRowsHtml = items
        .map(
            (item, idx) => `
            <tr style="height:24px;">
                <td class="cell center">${idx + 1}.</td>
                <td class="cell">${escapeHtml(item.productName)}</td>
                <td class="cell center">${item.quantity}</td>
                <td class="cell center">${escapeHtml(item.unit)}</td>
                ${showAmount ? `<td class="cell right">${item.unitPrice > 0 ? item.unitPrice.toFixed(2) : "0.00"}</td>` : ""}
                ${showAmount ? `<td class="cell right bold">${item.amount > 0 ? item.amount.toFixed(2) : "0.00"}</td>` : ""}
                <td class="cell">${escapeHtml(item.remarks)}</td>
            </tr>`
        )
        .join("");

    const fillerRowsHtml = Array.from({ length: fillerCount })
        .map(
            () => `
            <tr style="height:24px;">
                <td class="cell">&nbsp;</td>
                <td class="cell">&nbsp;</td>
                <td class="cell">&nbsp;</td>
                <td class="cell">&nbsp;</td>
                ${showAmount ? `<td class="cell">&nbsp;</td><td class="cell">&nbsp;</td>` : ""}
                <td class="cell">&nbsp;</td>
            </tr>`
        )
        .join("");

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 12px;
    line-height: 1.35;
    color: #000;
    background: #fff;
  }
  .sheet {
    border: 1px solid #000;
    padding: 0 10px;
    width: 100%;
    display: flex;
    flex-direction: column;
  }
  .title-box {
    text-align: center;
    padding: 8px 0 6px;
    border-bottom: 1px solid #000;
  }
  .party-row {
    display: flex;
    border-bottom: 1px solid #000;
    min-height: 85px;
  }
  .party-left {
    flex: 1;
    padding: 8px 6px 8px 0;
  }
  .v-divider {
    width: 1px;
    background: #000;
    flex-shrink: 0;
  }
  .meta-right {
    min-width: 210px;
    padding: 8px 0 8px 12px;
  }
  .intro {
    padding: 4px 0;
    font-size: 11px;
    font-style: italic;
    border-bottom: 1px solid #000;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  th {
    border: 1px solid #000;
    padding: 4px 6px;
    font-weight: bold;
    text-align: center;
    background: #fff;
    font-size: 11px;
  }
  .cell {
    border: 1px solid #000;
    padding: 3px 6px;
    vertical-align: middle;
    font-size: 12px;
    line-height: 1.3;
    word-wrap: break-word;
  }
  .center { text-align: center; }
  .right { text-align: right; }
  .left { text-align: left; }
  .bold { font-weight: bold; }
  .footer {
    display: flex;
    justify-content: flex-start;
    align-items: center;
    padding: 8px 0;
    border-top: 1px solid #000;
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="title-box">
      <div style="font-size:12px;font-weight:bold;">Sales Order</div>
      <div style="font-size:20px;font-weight:bold;letter-spacing:2px;">ESTIMATE</div>
    </div>

    <div class="party-row">
      <div class="party-left">
        <div style="font-style:italic;font-weight:bold;margin-bottom:2px;font-size:11px;">Party Details :</div>
        <div style="font-weight:bold;font-size:13px;">${escapeHtml(customerName)}</div>
        ${addrParts.map((l) => `<div style="font-size:11px;">${escapeHtml(l)}</div>`).join("")}
        ${addrCity ? `<div style="font-size:11px;">${escapeHtml(addrCity)}</div>` : ""}
        ${customerPhone ? `<div style="font-size:11px;">Ph: ${escapeHtml(customerPhone)}</div>` : ""}
        ${cust.gstin ? `<div style="font-size:11px;">GSTIN: ${escapeHtml(cust.gstin)}</div>` : ""}
      </div>
      <div class="v-divider"></div>
      <div class="meta-right">
        ${metaRows
            .map(
                ([k, v]) => `
          <div style="display:flex;gap:6px;margin-bottom:2px;">
            <span style="min-width:68px;font-size:11px;">${escapeHtml(k)}</span>
            <span>:</span>
            <strong style="font-size:11px;">${escapeHtml(v)}</strong>
          </div>`
            )
            .join("")}
      </div>
    </div>

    <div class="intro">We are pleased to receive the order for the following items :</div>

    <table>
      <colgroup>
        ${
            showAmount
                ? `<col style="width:38px;" /><col /><col style="width:55px;" /><col style="width:48px;" /><col style="width:80px;" /><col style="width:95px;" /><col style="width:130px;" />`
                : `<col style="width:42px;" /><col /><col style="width:65px;" /><col style="width:55px;" /><col style="width:150px;" />`
        }
      </colgroup>
      <thead>
        <tr>
          <th>S.N.</th>
          <th class="left">Description of Goods</th>
          <th>Qty.</th>
          <th>Unit</th>
          ${showAmount ? `<th class="right">Price (₹)</th><th class="right">Amount (₹)</th>` : ""}
          <th class="left">Remarks</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
        ${fillerRowsHtml}
        <tr style="height:28px;">
          <td colspan="${colSpanNotes}" class="cell" style="padding:4px 6px;font-size:11px;vertical-align:top;">
            <span class="bold">Notes: </span>${escapeHtml(notesText)}
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr style="height:26px;">
          <td colspan="2" class="cell right bold" style="padding-right:10px;font-size:11px;">Grand Total</td>
          <td class="cell center bold" style="font-size:11px;">${totalPcs}</td>
          <td class="cell center bold" style="font-size:11px;">Pcs.</td>
          ${
              showAmount
                  ? `<td class="cell right bold" style="font-size:11px;">—</td><td class="cell right bold" style="font-size:11px;">₹${fmtCurrency(totalAmount)}</td>`
                  : ""
          }
          <td class="cell"></td>
        </tr>
      </tfoot>
    </table>

    <div class="footer">
      <div style="font-size:10px;color:#555;">This is a computer-generated estimate.</div>
    </div>
  </div>
</body>
</html>`;
}
