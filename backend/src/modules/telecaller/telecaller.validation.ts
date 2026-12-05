import { z } from "zod";

export const TELECALLER_CALL_STATUSES = [
  "ANSWERED",
  "NOT_ANSWERED",
  "BUSY",
  "SWITCHED_OFF",
  "INVALID_NUMBER",
  "CALL_DISCONNECTED",
] as const;

export const FOLLOW_UP_STATUSES = ["PENDING", "COMPLETED", "CANCELLED"] as const;

export const createTelecallerSchema = z.object({
  telecallerCode: z.string().min(1, "Telecaller code is required").max(30),
  employeeId: z.union([z.number(), z.string(), z.bigint()]).transform((val) => BigInt(val)),
  status: z.enum(["Active", "Inactive"]).optional().default("Active"),
  remarks: z.string().optional().nullable(),
});

export const updateTelecallerSchema = z.object({
  telecallerCode: z.string().min(1).max(30).optional(),
  status: z.enum(["Active", "Inactive"]).optional(),
  remarks: z.string().optional().nullable(),
});

export const allocateCustomersSchema = z.object({
  customerIds: z.array(z.string().uuid("Invalid customer ID")).min(1, "Select at least one customer"),
});

export const removeCustomersSchema = z.object({
  customerIds: z.array(z.string().uuid("Invalid customer ID")).min(1, "Select at least one customer"),
});

export const createCallLogSchema = z.object({
  customerId: z.string().uuid("Invalid customer ID"),
  telecallerId: z.string().uuid().optional(),
  calledAt: z.string().datetime().optional().or(z.string().min(1)).optional(),
  callStatus: z.enum(TELECALLER_CALL_STATUSES),
  callPurpose: z.string().min(1, "Call purpose is required").max(150),
  callOutcome: z.string().max(150).optional().nullable(),
  callNotes: z.string().optional().nullable(),
  durationSeconds: z.number().int().min(0).optional().nullable(),
  followUpIdToResolve: z.string().uuid().optional().nullable(),
  scheduleFollowUp: z
    .object({
      scheduledAt: z.string().min(1, "Follow-up date and time is required"),
      notes: z.string().optional().nullable(),
    })
    .optional()
    .nullable(),
});

export const createBulkCallsSchema = z.object({
  telecallerId: z.string().uuid().optional(),
  callDate: z.string().min(1, "Call date is required"),
  entries: z
    .array(
      z.object({
        customerId: z.string().uuid("Invalid customer ID"),
        callTime: z.string().optional(),
        callStatus: z.enum(TELECALLER_CALL_STATUSES),
        callPurpose: z.string().min(1, "Call purpose is required").max(150),
        callOutcome: z.string().max(150).optional().nullable(),
        callNotes: z.string().optional().nullable(),
        followUpDate: z.string().optional().nullable(),
      })
    )
    .min(1, "Enter at least one call row"),
});

export const updateCallLogSchema = z.object({
  callStatus: z.enum(TELECALLER_CALL_STATUSES).optional(),
  callPurpose: z.string().min(1).max(150).optional(),
  callOutcome: z.string().max(150).optional().nullable(),
  callNotes: z.string().optional().nullable(),
  durationSeconds: z.number().int().min(0).optional().nullable(),
});

export const createFollowUpSchema = z.object({
  customerId: z.string().uuid("Invalid customer ID"),
  telecallerId: z.string().uuid().optional(),
  callLogId: z.string().uuid().optional().nullable(),
  scheduledAt: z.string().min(1, "Scheduled date and time is required"),
  notes: z.string().optional().nullable(),
});

export const completeFollowUpSchema = z.object({
  resolvedByCallLogId: z.string().uuid().optional().nullable(),
  notes: z.string().optional().nullable(),
});
