import { z } from "zod";

export const createSalesRepSchema = z.object({
  repCode: z.string().trim().optional().nullable(),
  employeeId: z
    .union([z.string(), z.number(), z.bigint()])
    .refine((val) => {
      try {
        const b = BigInt(val);
        return b > 0n;
      } catch {
        return false;
      }
    }, "Please select a valid employee")
    .transform((val) => BigInt(val)),
  assignedAreas: z.array(z.string()).optional().default([]),
  region: z.string().trim().min(1, "Region / Territory is required"),
  status: z.enum(["Active", "Inactive"]).optional().default("Active"),
  remarks: z.string().optional().nullable(),
  customerIds: z.array(z.string()).min(1, "Please allocate at least one customer for this Sales Rep"),
});

export const updateSalesRepSchema = z.object({
  assignedAreas: z.array(z.string()).optional(),
  region: z.string().trim().min(1, "Region / Territory cannot be empty").optional().nullable(),
  status: z.enum(["Active", "Inactive"]).optional(),
  remarks: z.string().optional().nullable(),
  customerIds: z.array(z.string()).min(1, "Please allocate at least one customer for this Sales Rep").optional(),
});

export const allocateCustomersSchema = z.object({
  customerIds: z.array(z.string()).min(1, "Please select at least one customer to allocate"),
});

export const removeCustomersSchema = z.object({
  customerIds: z.array(z.string()).min(1, "Please select at least one customer to remove"),
});

export const dailyEntryItemSchema = z
  .object({
    id: z.string().optional(),
    customerId: z.string().min(1, "Customer is required"),
    collectedAmount: z
      .union([z.number(), z.string()])
      .transform((val) => Math.max(0, Number(val) || 0))
      .default(0),
    paymentMode: z
      .enum(["CASH", "CHEQUE", "UPI", "BANK_TRANSFER", "FOLLOWUP_ONLY"])
      .default("CASH"),
    referenceNo: z.string().trim().optional().nullable(),
    chequePhotoUrl: z.string().trim().optional().nullable(),
    chequePhotoFileId: z.string().trim().optional().nullable(),
    promisedDate: z.string().optional().nullable(),
    remarks: z.string().trim().optional().nullable(),
    status: z
      .enum(["COMPLETED", "CHEQUE_PENDING", "PENDING_FOLLOWUP", "CANCELLED", "RESOLVED", "PENDING"])
      .default("COMPLETED"),
  })
  .refine(
    (data) => {
      if (data.paymentMode === "CHEQUE" && data.collectedAmount > 0) {
        return Boolean(data.chequePhotoUrl && data.chequePhotoUrl.trim().length > 0);
      }
      return true;
    },
    { message: "Cheque photo upload is required when payment mode is Cheque", path: ["chequePhotoUrl"] }
  );

export const saveDailyEntriesSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  entries: z.array(dailyEntryItemSchema).min(1, "Please provide at least one entry"),
});

export const recordHandoverSchema = z
  .object({
    amount: z
      .union([z.number(), z.string()])
      .optional()
      .default(0)
      .transform((val) => Number(val || 0)),
    expenseAmount: z
      .union([z.number(), z.string()])
      .optional()
      .default(0)
      .transform((val) => Number(val || 0)),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
    transferredTo: z.string().trim().optional().default("Sunsea Main Account"),
    paymentMode: z.string().optional().default("UPI"),
    referenceNo: z.string().trim().optional().nullable(),
    remarks: z.string().trim().optional().nullable(),
    expenseRemarks: z.string().trim().optional().nullable(),
    chequeEntryIds: z.array(z.string()).optional().default([]),
  })
  .refine(
    (data) =>
      data.amount > 0 ||
      data.expenseAmount > 0 ||
      (Array.isArray(data.chequeEntryIds) && data.chequeEntryIds.length > 0),
    "Please enter a Transfer Amount, Expense Amount, or select at least one Pending Cheque"
  );

export const createReminderSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  promisedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Promised date must be in YYYY-MM-DD format"),
  salesRepId: z.string().trim().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});

export const updateChequeStatusSchema = z.object({
  status: z.enum(["CHEQUE_PENDING", "CHEQUE_HANDED_OVER", "CHEQUE_APPROVED", "CHEQUE_REJECTED"]),
  remarks: z.string().trim().optional().nullable(),
});
