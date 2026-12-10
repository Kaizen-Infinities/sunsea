export interface StockJournalClipboardItem {
  itemType: "RAW_MATERIAL" | "FINISHED_GOOD" | "SALES_PRODUCT";
  itemId: string;
  quantity: string;
  uom: string;
  rate: string;
  remarks: string;
}

export interface StockJournalClipboardPayload {
  source: "SALES_RETURN";
  copiedAt: string;
  refNo: string;
  storeId: string;
  narration: string;
  items: StockJournalClipboardItem[];
}

const STORAGE_KEY = "sunsea_stock_journal_clipboard";

export function saveStockJournalClipboard(payload: StockJournalClipboardPayload): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  window.dispatchEvent(new Event("stock-journal-clipboard-updated"));
}

export function readStockJournalClipboard(): StockJournalClipboardPayload | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StockJournalClipboardPayload;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearStockJournalClipboard(): void {
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event("stock-journal-clipboard-updated"));
}

export function copySavedSalesReturnToStockJournal(ret: {
  returnNo?: string;
  storeId?: string | null;
  narration?: string | null;
  reason?: string | null;
  items?: Array<{
    productId?: string | number | null;
    salesProductId?: string | number | null;
    quantity?: number | string | null;
    uom?: string | null;
    unitPrice?: number | string | null;
    reason?: string | null;
  }>;
}): number {
  const validItems = (ret.items || []).filter(
    (it) => (it.salesProductId || it.productId) && Number(it.quantity || 0) > 0
  );
  if (validItems.length === 0) return 0;

  const refNo = ret.returnNo || "";
  saveStockJournalClipboard({
    source: "SALES_RETURN",
    copiedAt: new Date().toISOString(),
    refNo,
    storeId: ret.storeId || "",
    narration:
      ret.narration?.trim() ||
      (refNo ? `Transfer from Sales Return ${refNo}` : "Transfer from Sales Return"),
    items: validItems.map((it) => ({
      itemType: it.salesProductId ? "SALES_PRODUCT" : "FINISHED_GOOD",
      itemId: String(it.salesProductId || it.productId),
      quantity: String(it.quantity || 0),
      uom: it.uom || "",
      rate: String(it.unitPrice || 0),
      remarks: it.reason || ret.reason || (refNo ? `Return ${refNo}` : "Sales Return"),
    })),
  });

  return validItems.length;
}
