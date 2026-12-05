import apiClient from "../api/apiClient";

export interface SalesReturnItem {
  id?: string;
  productId: number;
  salesInvoiceItemId?: string | null;
  quantity: number;
  weight?: number | null;
  uom?: string | null;
  unitPrice: number;
  taxRate?: number;
  lineTotal?: number;
  reason?: string;
  description?: string;
  product?: { id: number; productName: string };
}

export interface SalesReturn {
  id: string;
  returnNo: string;
  returnDate: string;
  customerId: string;
  salesInvoiceId?: string | null;
  storeId?: string | null;
  store?: { storeId: string; storeName: string } | null;
  orgInvNo?: string | null;
  orgInvDate?: string | null;
  grRrNo?: string | null;
  transport?: string | null;
  vehicleNo?: string | null;
  billSundry?: { id: string; type: string; rate: string; amount: string }[] | null;
  reason?: string | null;
  subTotal?: number;
  taxAmount?: number;
  grandTotal: number;
  status: string;
  narration?: string | null;
  createdAt: string;
  customer?: {
    id: string;
    firmName: string;
    customerCode?: string;
    customerGradeId?: number | null;
    customerGrade?: { id: number; name: string } | null;
    grade?: string | null;
  };
  items: SalesReturnItem[];
}

export interface CreateSalesReturnDto {
  customerId: string;
  salesInvoiceId?: string;
  storeId?: string;
  returnDate?: string;
  orgInvNo?: string;
  orgInvDate?: string;
  grRrNo?: string;
  transport?: string;
  vehicleNo?: string;
  billSundry?: { id: string; type: string; rate: string; amount: string }[];
  reason?: string;
  narration?: string;
  companyId: string;
  items: {
    productId: number;
    salesInvoiceItemId?: string;
    quantity: number;
    weight?: number;
    uom?: string;
    unitPrice: number;
    taxRate?: number;
    reason?: string;
  }[];
}

export interface PurchaseReturnItem {
  id?: string;
  rawMaterialId: string;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
  reason?: string;
  description?: string;
  rawMaterial?: { rawMaterialId: string; name?: string; materialName?: string };
}

export interface PurchaseReturn {
  id: string;
  returnNo: string;
  returnDate: string;
  supplierId: number;
  grnInvoiceId?: string | null;
  grnInvoice?: { id: string; invoiceNo: string };
  reason?: string | null;
  grandTotal: number;
  status: string;
  narration?: string | null;
  createdAt: string;
  supplier?: { id: number; legalName: string; supplierCode: string };
  items: PurchaseReturnItem[];
}

export interface CreatePurchaseReturnDto {
  supplierId: number;
  grnInvoiceId?: string;
  storeId?: string;
  refundMode?: "CREDIT_NOTE" | "CASH" | "BANK";
  reason?: string;
  narration?: string;
  companyId: string;
  items: {
    rawMaterialId: string;
    quantity: number;
    unitPrice: number;
    reason?: string;
  }[];
}

export interface SalesReturnQueryParams {
  companyId?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface PurchaseReturnQueryParams {
  companyId?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export const returnService = {
  fetchSalesReturns: async (params?: string | SalesReturnQueryParams): Promise<SalesReturn[]> => {
    const finalParams = typeof params === "string" ? { companyId: params } : params;
    const response = await apiClient.get("/returns/sales", { params: finalParams });
    return response.data?.data || [];
  },

  createSalesReturn: async (data: CreateSalesReturnDto): Promise<SalesReturn> => {
    const response = await apiClient.post("/returns/sales", data);
    return response.data?.data;
  },

  fetchSalesReturnById: async (id: string): Promise<SalesReturn> => {
    const response = await apiClient.get(`/returns/sales/${id}`);
    return response.data?.data;
  },

  updateSalesReturn: async (id: string, data: CreateSalesReturnDto): Promise<SalesReturn> => {
    const response = await apiClient.put(`/returns/sales/${id}`, data);
    return response.data?.data;
  },

  emailSalesReturn: async (id: string, recipientEmail: string, subject?: string, message?: string): Promise<void> => {
    await apiClient.post(`/returns/sales/${id}/email`, { recipientEmail, subject, message });
  },

  whatsappSalesReturn: async (id: string, to: string, message?: string): Promise<void> => {
    await apiClient.post(`/returns/sales/${id}/whatsapp`, { to, message });
  },

  fetchPurchaseReturns: async (params?: string | PurchaseReturnQueryParams): Promise<PurchaseReturn[]> => {
    const finalParams = typeof params === "string" ? { companyId: params } : params;
    const response = await apiClient.get("/returns/purchase", { params: finalParams });
    return response.data?.data || [];
  },

  createPurchaseReturn: async (data: CreatePurchaseReturnDto): Promise<PurchaseReturn> => {
    const response = await apiClient.post("/returns/purchase", data);
    return response.data?.data;
  },

  fetchPurchaseReturnById: async (id: string): Promise<PurchaseReturn> => {
    const response = await apiClient.get(`/returns/purchase/${id}`);
    return response.data?.data;
  },

  updatePurchaseReturn: async (id: string, data: CreatePurchaseReturnDto): Promise<PurchaseReturn> => {
    const response = await apiClient.put(`/returns/purchase/${id}`, data);
    return response.data?.data;
  },
};
