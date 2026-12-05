export type StockJournalType = "TRANSFER" | "CONVERSION" | "CONSUMPTION" | "ADJUSTMENT";
export type StockJournalStatus = "DRAFT" | "POSTED" | "CANCELLED";
export type StockJournalSide = "SOURCE" | "DESTINATION";
export type StockJournalItemType = "RAW_MATERIAL" | "FINISHED_GOOD" | "SALES_PRODUCT";

export const STOCK_JOURNAL_TYPES: { value: StockJournalType; label: string }[] = [
  { value: "TRANSFER", label: "Store Transfer" },
  { value: "CONVERSION", label: "Assembly / Conversion" },
  { value: "CONSUMPTION", label: "Consumption" },
  { value: "ADJUSTMENT", label: "Stock Adjustment" },
];

export const STOCK_JOURNAL_ITEM_TYPES: { value: StockJournalItemType; label: string }[] = [
  { value: "RAW_MATERIAL", label: "Raw Material" },
  { value: "FINISHED_GOOD", label: "Finished Good" },
  { value: "SALES_PRODUCT", label: "Sales Product" },
];

export interface StockJournalItem {
  id?: string;
  side: StockJournalSide;
  itemType: StockJournalItemType;
  rawMaterialId?: string | null;
  productItemId?: string | null;
  salesProductId?: string | null;
  storeId: string;
  quantity: number;
  rate: number;
  amount: number;
  uom?: string | null;
  batchNo?: string | null;
  remarks?: string | null;
  store?: { storeId: string; storeName: string };
  rawMaterial?: { rawMaterialId: string; materialName: string; baseUom: string } | null;
  product?: { id: string; productCode: string; productName: string } | null;
  salesProduct?: { id: string; salesProductCode: string; salesProductName: string } | null;
}

export interface StockJournal {
  id: string;
  journalNo: string;
  journalDate: string;
  journalType: StockJournalType;
  status: StockJournalStatus;
  narration?: string | null;
  createdBy?: string | null;
  createdByName?: string;
  editHistory?: any[];
  createdAt: string;
  updatedAt: string;
  items: StockJournalItem[];
}
