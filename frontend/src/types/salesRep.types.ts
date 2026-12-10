export interface SalesRepEmployee {
  id: string;
  empCode: string;
  fullName: string;
  mobile?: string | null;
  email?: string | null;
  designation?: string | null;
  status?: string | null;
  photoUrl?: string | null;
  role?: {
    id: number;
    name: string;
    code?: string;
  } | null;
}

export interface SalesRep {
  id: string;
  companyId: string;
  repCode: string;
  employeeId: string;
  assignedAreas: string[];
  region?: string | null;
  status: "Active" | "Inactive";
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
  employee?: SalesRepEmployee | null;
  allocatedCustomerCount?: number;
  cashAmount?: number;
  upiAmount?: number;
  upiCount?: number;
  cashAndUpiAmount?: number;
  inHandBalance?: number;
  chequeAmount?: number;
  chequeCount?: number;
  bankTransferAmount?: number;
  totalCollectedAmount?: number;
  ledgerId?: number | null;
  ledgerCode?: string | null;
}

export interface AllocatedCustomer {
  id: string;
  allocationId?: string;
  allocatedDate?: string;
  customerCode: string;
  firmName: string;
  displayName?: string | null;
  mobile?: any;
  email?: string | null;
  gstin?: string | null;
  city?: string;
  state?: string;
  pincode?: string;
  addressLine?: string;
  outstandingAmount?: number | string;
  ledgerId?: number | null;
  status?: string;
  customerType?: string;
  customerGrade?: string;
}

export interface AvailableCustomer {
  id: string;
  customerCode: string;
  firmName: string;
  displayName?: string | null;
  mobile?: any;
  email?: string | null;
  gstin?: string | null;
  city?: string;
  state?: string;
  pincode?: string;
  addressLine?: string;
  outstandingAmount?: number | string;
  ledgerId?: number | null;
  status?: string;
  customerType?: string;
  customerGrade?: string;
}

export interface SalesRepFormData {
  repCode?: string;
  employeeId: string;
  assignedAreas: string[];
  region?: string | null;
  status: "Active" | "Inactive";
  remarks?: string | null;
  customerIds?: string[];
}

export type PaymentMode = "CASH" | "CHEQUE" | "UPI" | "BANK_TRANSFER" | "FOLLOWUP_ONLY";

export interface SalesRepDailyEntry {
  id: string;
  salesRepId: string;
  customerId: string;
  entryDate: string;
  collectedAmount: number;
  paymentMode: PaymentMode;
  referenceNo?: string;
  chequePhotoUrl?: string | null;
  chequePhotoFileId?: string | null;
  promisedDate?: string | null;
  remarks?: string;
  status: string;
  customer?: AllocatedCustomer | null;
}

export interface DailyEntriesResponse {
  salesRep: {
    id: string;
    repCode: string;
    fullName: string;
    empCode: string;
  };
  date: string;
  summary: {
    totalCollected: number;
    cashAmount?: number;
    upiAmount?: number;
    cashAndUpiAmount?: number;
    chequeAmount?: number;
    bankTransferAmount?: number;
    repInHandAmount?: number;
    totalVisits: number;
    totalReminders: number;
  };
  entries: SalesRepDailyEntry[];
}

export interface DailyEntryDraft {
  id?: string;
  customerId: string;
  customerCode?: string;
  customerName?: string;
  outstandingAmount?: number;
  initialOutstanding?: number;
  ledgerId?: number | null;
  city?: string;
  collectedAmount: number;
  paymentMode: PaymentMode;
  referenceNo?: string;
  chequePhotoUrl?: string | null;
  chequePhotoFileId?: string | null;
  promisedDate?: string;
  remarks?: string;
  status?: string;
}

export interface SalesRepReminder {
  id: string;
  entryDate: string;
  promisedDate: string;
  collectedAmount: number;
  paymentMode: PaymentMode;
  remarks?: string;
  customer?: AllocatedCustomer | null;
}

export type ChequeTransferStatus =
  | "CHEQUE_PENDING"
  | "CHEQUE_HANDED_OVER"
  | "CHEQUE_APPROVED"
  | "CHEQUE_REJECTED";

export interface ChequeTransferEntry {
  id: string;
  entryDate: string;
  salesRepId?: string | null;
  salesRepCode: string;
  salesRepName: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  collectedAmount: number;
  referenceNo?: string | null;
  chequePhotoUrl?: string | null;
  remarks?: string | null;
  status: ChequeTransferStatus | string;
}

export interface ChequeTransfersResponse {
  summary: {
    totalCount: number;
    totalAmount: number;
    pendingCount: number;
    pendingAmount: number;
    handedOverCount: number;
    handedOverAmount: number;
    approvedCount: number;
    approvedAmount: number;
    rejectedCount: number;
    rejectedAmount: number;
  };
  entries: ChequeTransferEntry[];
}
