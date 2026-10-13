export const generateCreditNoteHtml = (salesReturn: any, company: any): string => {
    const formatDate = (dateStr: string | null | undefined) => {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
    };

    const formatMoney = (amount: number | null | undefined) => {
        const n = Number(amount ?? 0);
        return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const numberToWords = (num: number): string => {
        const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
            "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
        const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
        const inWords = (n: number): string => {
            if (n < 20) return a[n];
            if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? " " + a[n % 10] : "");
            if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + inWords(n % 100) : "");
            if (n < 100000) return inWords(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + inWords(n % 1000) : "");
            if (n < 10000000) return inWords(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + inWords(n % 100000) : "");
            return inWords(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + inWords(n % 10000000) : "");
        };
        const rounded = Math.round(num);
        if (rounded === 0) return "Zero Only";
        return inWords(rounded) + " Only";
    };

    const getCustomerAddress = (cust: any) => {
        if (!cust) return null;
        if (Array.isArray(cust.addresses) && cust.addresses.length > 0) {
            const entry = cust.addresses.find((a: any) => a.is_default) || cust.addresses[0];
            const addr = entry?.address;
            if (addr && typeof addr === "object") return addr;
        }
        return null;
    };

    const formatAddr = (addr: any) => {
        if (!addr) return "";
        const parts = [
            addr.addressLine1 || addr.line1 || "",
            addr.addressLine2 || addr.line2 || "",
            addr.city || "",
            addr.state || "",
            addr.pincode || "",
        ].filter(Boolean);
        return parts.join(", ");
    };

    // Financial year label
    const retDate = salesReturn.returnDate ? new Date(salesReturn.returnDate) : new Date();
    const fy = retDate.getMonth() >= 3
        ? `${retDate.getFullYear()}-${String(retDate.getFullYear() + 1).slice(2)}`
        : `${retDate.getFullYear() - 1}-${String(retDate.getFullYear()).slice(2)}`;

    const cust = salesReturn.customer;
    const custName = cust?.displayName || cust?.firmName || "—";
    const custAddr = getCustomerAddress(cust);

    const items = salesReturn.items || [];
    const totalQty = items.reduce((s: number, i: any) => s + Number(i.quantity || 0), 0);
    const totalWeight = items.reduce((s: number, i: any) => s + Number(i.weight || 0), 0);
    const subTotal = items.reduce((s: number, i: any) => s + Number(i.lineTotal || (Number(i.quantity) * Number(i.unitPrice))), 0);

    // Bill sundry rows
    const sundryRows: any[] = Array.isArray(salesReturn.billSundry) ? salesReturn.billSundry : [];
    const sundryHtml = sundryRows
        .filter((r: any) => r.type && Number(r.amount) > 0)
        .map((r: any) => {
            const isNeg = r.type.includes("MINUS");
            const label = r.type.replace(/_/g, " ").replace(/\b(MINUS|PLUS)\b/gi, "").trim()
                .replace(/\b\w/g, (c: string) => c.toUpperCase());
            const rateStr = r.rate ? `@ ${r.rate} %` : "";
            return `
            <tr>
                <td colspan="3" style="border:1px solid #000;padding:4px 8px;text-align:right;font-size:12px;">
                    Less &nbsp;:&nbsp; ${label} ${isNeg ? "(-)" : "(+)"}
                </td>
                <td style="border:1px solid #000;padding:4px 8px;text-align:center;font-size:12px;">${rateStr}</td>
                <td colspan="2" style="border:1px solid #000;padding:4px 8px;text-align:right;font-size:12px;">
                    ${isNeg ? "" : "+"} ${formatMoney(Number(r.amount))}
                </td>
            </tr>`;
        }).join("");

    const grandTotal = Number(salesReturn.grandTotal ?? 0);
    const amountInWords = numberToWords(grandTotal);

    const companyName = company?.legalName || company?.companyName || "Company";
    const companyAddr = [
        company?.addressLine1 || company?.address || "",
        company?.city || "",
        company?.state || "",
    ].filter(Boolean).join(", ");

    // Empty rows padding
    const emptyRows = Math.max(0, 10 - items.length);
    const emptyRowHtml = Array.from({ length: emptyRows }).map(() => `
        <tr style="height:26px;">
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;"></td>
        </tr>`).join("");

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8"/>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: Arial, sans-serif; font-size: 13px; color: #000; background: #fff; }
        .page { width: 210mm; min-height: 297mm; padding: 10mm; margin: auto; }
        table { width: 100%; border-collapse: collapse; }
        td, th { border: 1px solid #000; padding: 4px 8px; font-size: 12px; }
        .no-border td { border: none; }
        .bold { font-weight: bold; }
        .right { text-align: right; }
        .center { text-align: center; }
    </style>
</head>
<body>
<div class="page">

    <!-- Header -->
    <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:4px;">
        <div style="font-size:11px;font-style:italic;color:#555;">Credit Note</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
            <div style="font-size:22px;font-weight:bold;letter-spacing:2px;">ESTIMATE</div>
            <div style="font-size:18px;font-weight:bold;">${fy}</div>
        </div>
        <div style="font-size:13px;font-weight:bold;">${companyName}</div>
        ${companyAddr ? `<div style="font-size:11px;">${companyAddr}</div>` : ""}
    </div>

    <!-- Party + Credit Note Fields -->
    <div style="display:flex;border:1px solid #000;margin-bottom:0;">
        <!-- Party Details -->
        <div style="flex:1.2;border-right:1px solid #000;padding:8px;">
            <div style="font-weight:bold;font-size:11px;margin-bottom:4px;">Party Details :</div>
            <div style="font-weight:bold;font-size:13px;">${custName}</div>
            ${custAddr ? `<div style="font-size:11px;margin-top:2px;">${formatAddr(custAddr)}</div>` : ""}
        </div>

        <!-- Credit Note Info -->
        <div style="flex:1;padding:8px;">
            <table class="no-border" style="font-size:12px;">
                <tr>
                    <td style="border:none;font-weight:bold;width:110px;padding:2px 4px;">Cr. Note No.</td>
                    <td style="border:none;padding:2px 4px;">: ${salesReturn.returnNo || "—"}</td>
                </tr>
                <tr>
                    <td style="border:none;font-weight:bold;padding:2px 4px;">Cr. Note Date</td>
                    <td style="border:none;padding:2px 4px;">: ${formatDate(salesReturn.returnDate)}</td>
                </tr>
                <tr>
                    <td style="border:none;font-weight:bold;padding:2px 4px;">Org. Inv. No.</td>
                    <td style="border:none;padding:2px 4px;">: ${salesReturn.orgInvNo || salesReturn.salesInvoice?.invoiceNo || ""}</td>
                </tr>
                <tr>
                    <td style="border:none;font-weight:bold;padding:2px 4px;">Org. Inv. Date</td>
                    <td style="border:none;padding:2px 4px;">: ${salesReturn.orgInvDate ? formatDate(salesReturn.orgInvDate) : ""}</td>
                </tr>
                <tr>
                    <td style="border:none;font-weight:bold;padding:2px 4px;">GR/RR No.</td>
                    <td style="border:none;padding:2px 4px;">: ${salesReturn.grRrNo || ""}</td>
                </tr>
                <tr>
                    <td style="border:none;font-weight:bold;padding:2px 4px;">Transport</td>
                    <td style="border:none;padding:2px 4px;">: ${salesReturn.transport || ""}</td>
                </tr>
                <tr>
                    <td style="border:none;font-weight:bold;padding:2px 4px;">Vehicle No.</td>
                    <td style="border:none;padding:2px 4px;">: ${salesReturn.vehicleNo || ""}</td>
                </tr>
            </table>
        </div>
    </div>

    <!-- Items Table -->
    <table style="margin-top:0;">
        <thead>
            <tr style="background:#f0f0f0;">
                <th style="width:35px;text-align:center;font-size:11px;">S.N</th>
                <th style="text-align:left;font-size:11px;">Description of Goods</th>
                <th style="width:60px;text-align:center;font-size:11px;">Qty.</th>
                <th style="width:55px;text-align:center;font-size:11px;">Unit</th>
                <th style="width:70px;text-align:right;font-size:11px;">Price</th>
                <th style="width:90px;text-align:right;font-size:11px;">Amount(₹)</th>
            </tr>
        </thead>
        <tbody>
            ${items.map((item: any, idx: number) => {
                const qty = Number(item.quantity || 0);
                const price = Number(item.unitPrice || 0);
                const amount = Number(item.lineTotal || qty * price);
                const unit = item.product?.uom?.uomName || item.uom || "Pcs.";
                const name = item.product?.productName || item.description || `Item #${idx + 1}`;
                return `
                <tr style="height:28px;">
                    <td style="text-align:center;">${idx + 1}.</td>
                    <td>${name}</td>
                    <td style="text-align:center;">${qty}</td>
                    <td style="text-align:center;">${unit}</td>
                    <td style="text-align:right;">${price.toFixed(2)}</td>
                    <td style="text-align:right;">${formatMoney(amount)}</td>
                </tr>`;
            }).join("")}
            ${emptyRowHtml}
        </tbody>
        <tfoot>
            <tr style="font-weight:bold;">
                <td colspan="2" style="text-align:right;">Total</td>
                <td style="text-align:center;">${totalQty} Units</td>
                <td style="text-align:center;">${totalWeight.toFixed(1)} KG</td>
                <td></td>
                <td style="text-align:right;">${formatMoney(subTotal)}</td>
            </tr>
            ${sundryHtml}
            <tr style="font-weight:bold;background:#f9f9f9;">
                <td colspan="2" style="text-align:right;font-size:13px;">Grand Total</td>
                <td style="text-align:center;">${totalQty} Units</td>
                <td></td>
                <td style="text-align:right;">₹</td>
                <td style="text-align:right;font-size:14px;">${formatMoney(grandTotal)}</td>
            </tr>
        </tfoot>
    </table>

    <!-- Amount in Words -->
    <div style="border:1px solid #000;border-top:none;padding:6px 8px;font-size:12px;">
        <span style="font-weight:bold;">Rupees </span>${amountInWords}
    </div>

    <!-- Footer -->
    <div style="display:flex;border:1px solid #000;border-top:none;margin-top:0;">
        <div style="flex:1;border-right:1px solid #000;padding:8px;">
            <div style="font-weight:bold;font-size:11px;margin-bottom:4px;">Terms &amp; Conditions</div>
            <div style="font-size:11px;">E. &amp; O.E.</div>
            <div style="margin-top:30px;font-weight:bold;font-size:11px;">Receiver's Signature :</div>
            <div style="margin-top:30px;"></div>
        </div>
        <div style="flex:1;padding:8px;display:flex;flex-direction:column;justify-content:space-between;">
            <div></div>
            <div style="text-align:right;">
                <div style="font-size:11px;">For <strong>ESTIMATE</strong></div>
                <div style="margin-top:30px;font-weight:bold;">${fy}</div>
                <div style="margin-top:8px;font-size:11px;font-weight:bold;">Authorised Signatory</div>
            </div>
        </div>
    </div>

</div>
</body>
</html>`;
};
