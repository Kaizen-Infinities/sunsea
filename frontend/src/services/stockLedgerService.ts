import apiClient from "../api/apiClient";

export interface StockLedgerEntry {
  id: string;
  itemCode?: string;
  itemName?: string;
  uom?: string;
  txnDateTime: string;
  storeId: string;
  storeName: string;
  txnType: string;
  refDoc: string;
  remarks: string;
  inward: number;
  outward: number;
  balance: number;
}

export interface StockLedgerResponse {
  item: {
    id: string;
    code: string;
    name: string;
    uom: string;
    currentStock: number;
  };
  openingStock: number;
  totalInward: number;
  totalOutward: number;
  closingStock: number;
  entries: StockLedgerEntry[];
}

export const stockLedgerService = {
  getLedger: async (params: {
    itemType: "ALL" | "RAW_MATERIAL" | "FINISHED_GOOD";
    itemId?: string;
    storeId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<StockLedgerResponse> => {
    const res = await apiClient.get("/stock-ledger", { params });
    return res.data?.data || res.data;
  },
};
