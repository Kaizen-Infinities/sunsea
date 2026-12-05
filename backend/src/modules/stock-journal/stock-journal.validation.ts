import { z } from "zod";

export const stockJournalItemSchema = z
  .object({
    side: z.enum(["SOURCE", "DESTINATION"]),
    itemType: z.enum(["RAW_MATERIAL", "FINISHED_GOOD", "SALES_PRODUCT"]),
    rawMaterialId: z.string().optional().nullable(),
    productItemId: z.union([z.string(), z.number()]).optional().nullable(),
    salesProductId: z.union([z.string(), z.number()]).optional().nullable(),
    storeId: z.string().min(1, "Store is required"),
    quantity: z.union([z.number(), z.string()]).transform((v) => Number(v)),
    rate: z
      .union([z.number(), z.string()])
      .optional()
      .default(0)
      .transform((v) => Number(v) || 0),
    uom: z.string().optional().nullable(),
    batchNo: z.string().optional().nullable(),
    remarks: z.string().optional().nullable(),
  })
  .refine((d) => d.quantity > 0, {
    message: "Quantity must be greater than 0",
    path: ["quantity"],
  })
  .refine(
    (d) =>
      (d.itemType === "RAW_MATERIAL" && Boolean(d.rawMaterialId)) ||
      (d.itemType === "FINISHED_GOOD" && Boolean(d.productItemId)) ||
      (d.itemType === "SALES_PRODUCT" && Boolean(d.salesProductId)),
    {
      message: "Item reference is required for the selected item type",
      path: ["rawMaterialId"],
    }
  );

export const createStockJournalSchema = z.object({
  journalNo: z.string().optional(),
  journalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  journalType: z.enum(["TRANSFER", "CONVERSION", "CONSUMPTION", "ADJUSTMENT"]).default("TRANSFER"),
  status: z.enum(["DRAFT", "POSTED"]).default("POSTED"),
  narration: z.string().optional().nullable(),
  items: z.array(stockJournalItemSchema).min(1, "At least one item is required"),
});

export const updateStockJournalSchema = z.object({
  journalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  journalType: z.enum(["TRANSFER", "CONVERSION", "CONSUMPTION", "ADJUSTMENT"]).optional(),
  narration: z.string().optional().nullable(),
  items: z.array(stockJournalItemSchema).min(1).optional(),
});
