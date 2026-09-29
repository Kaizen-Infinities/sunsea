export const generateInvoiceHtml = (invoice: any, company: any): string => {
    const formatDate = (dateStr: string | null | undefined) => {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return String(dateStr);
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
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

    const getMobileFromCustomer = (cust: any) => {
        if (!cust) return "";
        const m = cust.mobile;
        if (Array.isArray(m) && m.length > 0) {
            return m[0].number || m[0].value || "";
        }
        if (typeof m === "string") return m;
        return "";
    };

    const getCustomerAddress = (cust: any) => {
        if (!cust || !Array.isArray(cust.addresses) || cust.addresses.length === 0) return null;
        const defaultEntry = cust.addresses.find((a: any) => a.is_default) || cust.addresses[0];
        const addr = defaultEntry?.address;
        if (!addr || typeof addr !== "object") return null;
        return {
            addressLine1: addr.addressLine1 || addr.line1 || "",
            addressLine2: addr.addressLine2 || addr.line2 || "",
            city: addr.city || "",
            state: addr.state || "",
            pincode: addr.pincode || "",
        };
    };

    const isInterState = (invoice.items || []).some((item: any) => Number(item.igstAmount) > 0);

    const itemsWithTax = (invoice.items || []).map((item: any) => {
        const qty = Number(item.quantity ?? item.dispatchedQuantity ?? item.qty ?? 0);
        const rate = Number(item.unitPrice ?? item.rate ?? 0);
        const amount = Number(item.amount ?? qty * rate);
        const taxPercent = Number(item.taxRate ?? item.taxPercent ?? item.tax ?? item.gstRate ?? 0);

        const cgstRate = Number(item.cgstRate ?? (isInterState ? 0 : taxPercent / 2));
        const sgstRate = Number(item.sgstRate ?? (isInterState ? 0 : taxPercent / 2));
        const igstRate = Number(item.igstRate ?? (isInterState ? taxPercent : 0));

        const cgstAmount = Number(item.cgstAmount ?? (amount * cgstRate) / 100);
        const sgstAmount = Number(item.sgstAmount ?? (amount * sgstRate) / 100);
        const igstAmount = Number(item.igstAmount ?? (amount * igstRate) / 100);
        const totalAmount = amount + cgstAmount + sgstAmount + igstAmount;

        return {
            ...item,
            qty,
            rate,
            amount,
            weight: Number(item.weight || 0),
            cgstRate,
            sgstRate,
            igstRate,
            cgstAmount,
            sgstAmount,
            igstAmount,
            totalAmount,
        };
    });

    const totalCgst = itemsWithTax.reduce((s: number, i: any) => s + i.cgstAmount, 0);
    const totalSgst = itemsWithTax.reduce((s: number, i: any) => s + i.sgstAmount, 0);
    const totalIgst = itemsWithTax.reduce((s: number, i: any) => s + i.igstAmount, 0);
    const totalTaxable = itemsWithTax.reduce((s: number, i: any) => s + i.amount, 0);
    const totalTax = totalCgst + totalSgst + totalIgst;
    const totalWeight = itemsWithTax.reduce((s: number, i: any) => s + Number(i.weight || 0), 0);

    const invoiceDiscount = Number(invoice?.totalDiscount || 0);
    const invDiscountValue = Number(invoice?.discountValue || 0);
    const invDiscountType = (invoice as any)?.discountType || "";

    const CHARGE_META: Record<string, { label: string; sign: 1 | -1 }> = {
        LORRY_FREIGHT: { label: "Lorry Freight", sign: 1 }, LORRY_FREIGHT_MINUS: { label: "Lorry Freight", sign: -1 },
        OTHERS_PLUS: { label: "Others", sign: 1 }, OTHERS_MINUS: { label: "Others", sign: -1 },
        ROUND_OFF_PLUS: { label: "Round Off", sign: 1 }, ROUND_OFF_MINUS: { label: "Round Off", sign: -1 },
        TDS: { label: "TDS", sign: -1 },
    };

    const DEFAULT_SUNDRY_OPTIONS = [
        { label: "Lorry Freight (+)", value: "LORRY_FREIGHT_PLUS", sign: 1 },
        { label: "Lorry Freight (-)", value: "LORRY_FREIGHT_MINUS", sign: -1 },
        { label: "Discount (+)", value: "DISCOUNT_PLUS", sign: 1 },
        { label: "Discount (-)", value: "DISCOUNT_MINUS", sign: -1 },
        { label: "Others (+)", value: "OTHERS_PLUS", sign: 1 },
        { label: "Others (-)", value: "OTHERS_MINUS", sign: -1 },
        { label: "Round Off (+)", value: "ROUND_OFF_PLUS", sign: 1 },
        { label: "Round Off (-)", value: "ROUND_OFF_MINUS", sign: -1 },
        { label: "TDS (-)", value: "TDS", sign: -1 },
    ];

    const viewChargeRows: any[] = [];
    if (invoice?.narration) {
        try {
            const parsed = JSON.parse(invoice.narration);
            (parsed?.__chargeRows__ || [])
                .filter((r: any) => Number(r.amount) > 0)
                .forEach((r: any) => viewChargeRows.push({
                    label: CHARGE_META[r.type]?.label || r.type,
                    sign: CHARGE_META[r.type]?.sign ?? 1,
                    amount: Number(r.amount)
                }));
        } catch {}
    }

    const sundry = invoice?.billSundry;
    if (Array.isArray(sundry)) {
        sundry.filter((r: any) => Number(r.amount) > 0).forEach((r: any) => {
            const opt = DEFAULT_SUNDRY_OPTIONS.find(o => o.value === r.type);
            const sign = (opt?.sign ?? 1);
            const cleanLabel = (r.type || "Sundry")
                .replace(/_/g, " ")
                .replace(/\b(MINUS|PLUS|minus|plus)\b/gi, "")
                .replace(/\s+/g, " ")
                .trim()
                .replace(/\b\w/g, (c: string) => c.toUpperCase());
            viewChargeRows.push({ label: cleanLabel || "Sundry", sign, amount: Number(r.amount) });
        });
    }

    const signedChargeTotal = viewChargeRows.reduce((s: number, r: any) => s + (r.sign === -1 ? -r.amount : r.amount), 0);
    const grandTotal = itemsWithTax.length > 0
        ? Math.max(0, totalTaxable - invoiceDiscount) + totalTax + signedChargeTotal
        : Number(invoice?.grandTotal ?? 0);

    const amountInWords = numberToWords(grandTotal);

    // Customer & Addresses
    const cust = invoice.customer;
    const so = invoice.salesOrder;
    const custName = cust?.displayName || cust?.firmName || "N/A";
    const mobile = so?.mobile || getMobileFromCustomer(cust);

    const billingAddr = {
        line1: so?.billingAddressLine1 || cust?.billingAddressLine1 || "",
        city: so?.billingCity || cust?.billingCity || "",
        state: so?.billingState || cust?.billingState || "",
        pincode: so?.billingPincode || cust?.billingPincode || "",
    };
    if (!billingAddr.line1) {
        const addr = getCustomerAddress(cust);
        if (addr) {
            billingAddr.line1 = addr.addressLine1;
            billingAddr.city = addr.city;
            billingAddr.state = addr.state;
            billingAddr.pincode = addr.pincode;
        }
    }

    const shippingAddr = {
        line1: invoice.shippingAddressLine1 || so?.shippingAddressLine1 || "",
        city: invoice.shippingCity || so?.shippingCity || "",
        state: invoice.shippingState || so?.shippingState || "",
        pincode: invoice.shippingPincode || so?.shippingPincode || "",
    };
    if (!shippingAddr.line1 && Array.isArray(cust?.addresses) && cust.addresses.length > 1) {
        const secondAddr = cust.addresses[1]?.address || cust.addresses[1];
        shippingAddr.line1 = secondAddr?.addressLine1 || secondAddr?.line1 || "";
        shippingAddr.city = secondAddr?.city || "";
        shippingAddr.state = secondAddr?.state || "";
        shippingAddr.pincode = secondAddr?.pincode || "";
    }
    if (!shippingAddr.line1) {
        shippingAddr.line1 = billingAddr.line1;
        shippingAddr.city = billingAddr.city;
        shippingAddr.state = billingAddr.state;
        shippingAddr.pincode = billingAddr.pincode;
    }

    const formatAddr = (a: { line1: string; city: string; state: string; pincode: string }) =>
        [a.line1, a.city, a.state ? `${a.state}${a.pincode ? ` - ${a.pincode}` : ""}` : a.pincode].filter(Boolean).join(", ");

    const transportName = (invoice.transport as any)?.name || invoice.salesOrder?.transportName || invoice.transportName || "—";
    const refOrderNo = invoice.salesOrder?.orderNo || "";
    const numberOfBundle = invoice.numberOfBundle ? String(invoice.numberOfBundle) : "";
    const dcNo = invoice.dcNo || "";

    // Opening & Closing balance
    let customerBalanceHtml = "";
    if (invoice.customer) {
        const rawOpenBal = Number(cust.balanceAmount ?? cust.netBalance ?? cust.openingBalance ?? 0);
        const rawBType = (cust.balanceType || cust.openingBalanceType || "").toString().toUpperCase();
        let currentSignedBal = (rawBType.startsWith("C") ? -1 : 1) * rawOpenBal;
        currentSignedBal -= Number(invoice.grandTotal || 0);

        const ob = currentSignedBal;
        const cb = currentSignedBal + grandTotal;

        const obAbs = Math.abs(ob);
        const obType = ob > 0 ? "Dr" : ob < 0 ? "Cr" : "";
        const cbAbs = Math.abs(cb);
        const cbType = cb > 0 ? "Dr" : cb < 0 ? "Cr" : "";

        customerBalanceHtml = `
            <div class="border-t border-black">
                <table class="w-full text-[13px]">
                    <tbody>
                        <tr>
                            <td class="px-2 py-1 text-right">Opening Balance</td>
                            <td class="px-2 py-1 text-right w-[120px]">
                                ₹${obAbs.toLocaleString("en-IN", { minimumFractionDigits: 2 })} ${obType}
                            </td>
                        </tr>
                        <tr>
                            <td class="px-2 py-1 text-right">Invoice Amount</td>
                            <td class="px-2 py-1 text-right">
                                ₹${grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </td>
                        </tr>
                        <tr>
                            <td class="px-2 py-1 text-right font-bold text-[14px]">Closing Balance</td>
                            <td class="px-2 py-1 text-right font-bold text-[15px]">
                                ₹${cbAbs.toLocaleString("en-IN", { minimumFractionDigits: 2 })} ${cbType}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;
    }

    const emptyRowCount = Math.max(0, 8 - itemsWithTax.length);
    let emptyRowsHtml = "";
    for (let i = 0; i < emptyRowCount; i++) {
        emptyRowsHtml += `
            <tr style="height: 24px;">
                <td class="border border-black px-2 py-1 text-center"></td>
                <td class="border border-black px-2 py-1"></td>
                <td class="border border-black px-2 py-1 text-right"></td>
                <td class="border border-black px-2 py-1 text-right"></td>
                <td class="border border-black px-2 py-1 text-right"></td>
            </tr>
        `;
    }

    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <script src="https://cdn.tailwindcss.com"></script>
        <style>
            body { 
                font-family: Arial, Helvetica, sans-serif; 
                -webkit-print-color-adjust: exact; 
                print-color-adjust: exact; 
                background: #fff;
                color: #000;
                margin: 0;
                padding: 10mm;
            }
            .border-collapse { border-collapse: collapse; }
            * { color: #000 !important; border-color: #000 !important; }
        </style>
    </head>
    <body class="bg-white text-black">
        <div class="max-w-[850px] mx-auto font-[Arial,sans-serif] border-[2px] border-black box-border text-[13px] font-medium p-6">
            <div>
                <!-- Header -->
                <div class="text-center border-b-[2px] border-black px-3 py-3">
                    <div class="text-base uppercase font-bold tracking-[3px]">INVOICE</div>
                </div>

                <!-- Invoice meta block -->
                <div class="flex border-b-[2px] border-black">
                    <div class="flex-1 border-r-[2px] border-black p-3 space-y-1.5">
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">Invoice No.</span>
                            <span class="font-semibold">: ${invoice.invoiceNo}</span>
                        </div>
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">Dated</span>
                            <span class="font-semibold">: ${formatDate(invoice.invoiceDate)}</span>
                        </div>
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">Due Date</span>
                            <span class="font-semibold">: ${formatDate(invoice.dueDate)}</span>
                        </div>
                    </div>
                    <div class="flex-1 p-3 space-y-1.5">
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">Transport</span>
                            <span class="font-semibold">: ${transportName}</span>
                        </div>
                        ${refOrderNo ? `
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">Ref. Order No.</span>
                            <span class="font-semibold">: ${refOrderNo}</span>
                        </div>` : ''}
                        ${numberOfBundle ? `
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">No. of Bundle</span>
                            <span class="font-semibold">: ${numberOfBundle}</span>
                        </div>` : ''}
                        ${dcNo ? `
                        <div class="flex text-[13px]">
                            <span class="w-[120px] font-bold">DC No</span>
                            <span class="font-semibold">: ${dcNo}</span>
                        </div>` : ''}
                    </div>
                </div>

                <!-- Billed To / Shipped To -->
                <div class="flex border-b-[2px] border-black">
                    <div class="flex-1 border-r-[2px] border-black p-3">
                        <div class="font-bold mb-1.5 text-[12px] uppercase tracking-wide">Billed to :</div>
                        <div class="font-semibold">${custName}</div>
                        <div class="font-semibold">${formatAddr(billingAddr)}</div>
                        ${mobile ? `<div class="mt-1 font-semibold">Mobile: ${mobile}</div>` : ''}
                    </div>
                    <div class="flex-1 p-3">
                        <div class="font-bold mb-1.5 text-[12px] uppercase tracking-wide">Shipped to :</div>
                        <div class="font-semibold">${custName}</div>
                        <div class="font-semibold">${formatAddr(shippingAddr)}</div>
                    </div>
                </div>

                <!-- Items Table -->
                <table class="w-full border-collapse text-[13px]">
                    <thead>
                        <tr>
                            <th class="border border-black px-2 py-1 text-[11px] font-bold uppercase bg-gray-100 text-center" style="width: 35px;">S.N.</th>
                            <th class="border border-black px-2 py-1 text-[11px] font-bold uppercase bg-gray-100 text-left">Description of Goods</th>
                            <th class="border border-black px-2 py-1 text-[11px] font-bold uppercase bg-gray-100 text-right" style="width: 55px;">Qty.</th>
                            <th class="border border-black px-2 py-1 text-[11px] font-bold uppercase bg-gray-100 text-right" style="width: 60px;">Price</th>
                            <th class="border border-black px-2 py-1 text-[11px] font-bold uppercase bg-gray-100 text-right" style="width: 80px;">Amount(Rs.)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsWithTax.map((item: any, idx: number) => `
                            <tr style="height: 30px;">
                                <td class="border border-black px-2 py-1 text-center">${idx + 1}.</td>
                                <td class="border border-black px-2 py-1 text-left">${item.description || item.product?.productName || "N/A"}</td>
                                <td class="border border-black px-2 py-1 text-right">${item.qty}</td>
                                <td class="border border-black px-2 py-1 text-right">${item.rate.toFixed(2)}</td>
                                <td class="border border-black px-2 py-1 text-right">${item.amount.toFixed(2)}</td>
                            </tr>
                        `).join('')}
                        ${emptyRowsHtml}
                        ${itemsWithTax.length === 0 ? `
                            <tr>
                                <td colspan="5" class="border border-black px-2 py-4 text-center text-slate-500">
                                    No items found for this invoice.
                                </td>
                            </tr>
                        ` : ''}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colspan="4" class="border border-black px-2 py-1 text-right font-bold">Total</td>
                            <td class="border border-black px-2 py-1 text-right font-bold">${formatMoney(totalTaxable)}</td>
                        </tr>
                        ${invoiceDiscount > 0 ? `
                            <tr>
                                <td colspan="4" class="border border-black px-2 py-1 text-right text-[13px] text-red-600">
                                    Discount ${invDiscountValue > 0 ? `(${invDiscountValue}${invDiscountType === "PERCENT" ? "%" : " Flat"})` : ""} (-)
                                </td>
                                <td class="border border-black px-2 py-1 text-right text-[13px] text-red-600">- ${formatMoney(invoiceDiscount)}</td>
                            </tr>
                            <tr>
                                <td colspan="4" class="border border-black px-2 py-1 text-right text-[13px]">Taxable Amount</td>
                                <td class="border border-black px-2 py-1 text-right text-[13px]">${formatMoney(totalTaxable - invoiceDiscount)}</td>
                            </tr>
                        ` : ''}
                        ${totalTax > 0 ? (isInterState ? `
                            <tr>
                                <td colspan="4" class="border border-black px-2 py-1 text-right text-[13px]">IGST</td>
                                <td class="border border-black px-2 py-1 text-right text-[13px]">+ ${formatMoney(totalIgst)}</td>
                            </tr>
                        ` : `
                            <tr>
                                <td colspan="4" class="border border-black px-2 py-1 text-right text-[13px]">CGST</td>
                                <td class="border border-black px-2 py-1 text-right text-[13px]">+ ${formatMoney(totalCgst)}</td>
                            </tr>
                            <tr>
                                <td colspan="4" class="border border-black px-2 py-1 text-right text-[13px]">SGST</td>
                                <td class="border border-black px-2 py-1 text-right text-[13px]">+ ${formatMoney(totalSgst)}</td>
                            </tr>
                        `) : ''}
                        ${viewChargeRows.map(cr => `
                            <tr>
                                <td colspan="4" class="border border-black px-2 py-1 text-right text-[11px]">
                                    ${cr.label}
                                </td>
                                <td class="border border-black px-2 py-1 text-right text-[11px]">
                                    ${cr.sign === 1 ? "+" : "-"} ${formatMoney(cr.amount)}
                                </td>
                            </tr>
                        `).join('')}
                        <tr>
                            <td colspan="4" class="border border-black px-2 py-1 text-right font-bold">Grand Total</td>
                            <td class="border border-black px-2 py-1 text-right font-bold">${formatMoney(grandTotal)}</td>
                        </tr>
                    </tfoot>
                </table>

                <!-- Amount in words -->
                <div class="px-3 py-2.5 border-t-[2px] border-black text-[13px]">
                    <span class="font-bold">Amount in Words:</span> Rupees ${amountInWords}
                </div>

                <!-- Customer Balance -->
                ${customerBalanceHtml}
            </div>

            <div>
                <!-- Notes -->
                ${invoice.notes ? `
                    <div class="px-2 py-2 border-t border-black text-[13px]">
                        <span class="font-bold">Notes :</span> ${invoice.notes}
                    </div>
                ` : ''}

                <!-- Footer: Terms + Signature -->
                <div class="flex border-t-[2px] border-black text-[13px] mt-4">
                    <div class="flex-1 border-r border-black p-3">
                        <div class="font-bold text-[12px] uppercase tracking-wide">Receiver's Signature :</div>
                        <div class="mt-10"></div>
                    </div>
                    <div class="flex-1 p-3 flex flex-col justify-between">
                        <div></div>
                        <div class="text-right font-bold mt-10">
                            For ${company?.legalName || company?.companyName || "Company"}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </body>
    </html>
    `;
};
