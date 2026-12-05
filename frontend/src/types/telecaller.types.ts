export type TelecallerCallStatus =
  | "ANSWERED"
  | "NOT_ANSWERED"
  | "BUSY"
  | "SWITCHED_OFF"
  | "INVALID_NUMBER"
  | "CALL_DISCONNECTED";

export type FollowUpStatus = "PENDING" | "COMPLETED" | "CANCELLED" | "OVERDUE";

export const CALL_STATUS_OPTIONS: { value: TelecallerCallStatus; label: string }[] = [
  { value: "ANSWERED", label: "Answered" },
  { value: "NOT_ANSWERED", label: "Not Answered" },
  { value: "BUSY", label: "Busy" },
  { value: "SWITCHED_OFF", label: "Switched Off" },
  { value: "INVALID_NUMBER", label: "Invalid Number" },
  { value: "CALL_DISCONNECTED", label: "Call Disconnected" },
];

export const CALL_PURPOSE_OPTIONS = [
  { value: "Payment Follow-up", label: "Payment Follow-up" },
  { value: "New Order Inquiry", label: "New Order Inquiry" },
  { value: "Product Inquiry", label: "Product Inquiry" },
  { value: "Order Confirmation", label: "Order Confirmation" },
  { value: "Feedback / Support", label: "Feedback / Support" },
  { value: "General Follow-up", label: "General Follow-up" },
];

export interface TelecallerEmployee {
  id: string;
  empCode: string;
  fullName: string;
  mobile?: any;
  email?: string;
  status?: string;
}

export interface Telecaller {
  id: string;
  companyId: string;
  telecallerCode: string;
  employeeId: string;
  status: string;
  remarks?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  updatedBy?: string | null;
  updatedByName?: string | null;
  editHistory?: any[];
  createdAt: string;
  updatedAt: string;
  employee?: TelecallerEmployee;
  _count?: {
    allocatedCustomers: number;
    callLogs: number;
    followUps: number;
  };
}

export interface TelecallerFormData {
  telecallerCode: string;
  employeeId: string;
  status: "Active" | "Inactive";
  remarks?: string;
}

export interface TelecallerCallLog {
  id: string;
  telecallerId: string;
  customerId: string;
  calledAt: string;
  callStatus: TelecallerCallStatus;
  callPurpose: string;
  callOutcome?: string | null;
  callNotes?: string | null;
  durationSeconds?: number | null;
  createdBy?: string | null;
  createdByName?: string | null;
  updatedBy?: string | null;
  updatedByName?: string | null;
  editHistory?: any[];
  createdAt: string;
  updatedAt: string;
  telecaller?: Telecaller;
  customer?: {
    id: string;
    customerCode: string;
    firmName: string;
    displayName?: string | null;
    mobile?: any;
    email?: string | null;
  };
  triggeredFollowUps?: TelecallerFollowUp[];
}

export interface TelecallerFollowUp {
  id: string;
  telecallerId: string;
  customerId: string;
  callLogId?: string | null;
  resolvedByCallLogId?: string | null;
  scheduledAt: string;
  notes?: string | null;
  status: "PENDING" | "COMPLETED" | "CANCELLED";
  isOverdue?: boolean;
  completedAt?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  updatedBy?: string | null;
  updatedByName?: string | null;
  editHistory?: any[];
  createdAt: string;
  telecaller?: Telecaller;
  customer?: {
    id: string;
    customerCode: string;
    firmName: string;
    displayName?: string | null;
    mobile?: any;
    email?: string | null;
  };
  callLog?: {
    id: string;
    calledAt: string;
    callStatus: TelecallerCallStatus;
    callPurpose: string;
    callNotes?: string | null;
  };
}

export interface TelecallerWorkspaceCustomer {
  allocationId: string;
  telecallerId: string;
  telecallerName: string;
  telecallerCode: string;
  allocatedDate: string;
  customer: any;
  lastCall: TelecallerCallLog | null;
  nextFollowUp: TelecallerFollowUp | null;
}

export interface TelecallerDashboardResponse {
  metrics: {
    totalCustomers: number;
    totalCalls: number;
    answeredCalls: number;
    unansweredCalls: number;
    followUps: number;
    completedFollowUps: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
  };
  statusBreakdown: { status: TelecallerCallStatus; count: number }[];
  teamPerformance: {
    telecallerId: string;
    telecallerCode: string;
    telecallerName: string;
    status: string;
    totalCustomers: number;
    totalCalls: number;
    answeredCalls: number;
    unansweredCalls: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
    completedFollowUps: number;
    answerRate: number;
  }[];
}

export interface TelecallerReportRow {
  id: string;
  calledAt: string;
  callStatus: TelecallerCallStatus;
  callPurpose: string;
  callOutcome: string;
  callNotes: string;
  durationSeconds?: number | null;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerMobile?: any;
  telecallerId: string;
  telecallerCode: string;
  telecallerName: string;
  followUpDate: string | null;
  followUpStatus: string;
}
