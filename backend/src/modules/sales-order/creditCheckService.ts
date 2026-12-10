import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";

const fmtInr = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const creditCheckService = {
  /**
   * Returns the customer's signed live ledger balance (Dr positive, Cr negative),
   * matching customer.service.ts and frontend creditLimitUtils.
   */
  getCustomerLiveBalance: async (customerId: string): Promise<number> => {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { openingBalance: true, openingBalanceType: true },
    });
    if (!customer) {
      throw new ApiError(404, "Customer not found");
    }

    try {
      const { receivableService } = require("../accounts/receivable.service");
      const summaries = await receivableService.getReceivableSummaries({ customerId });
      if (summaries && summaries.length > 0) {
        return Number(summaries[0].netBalance || 0);
      }
    } catch {
      // Fallback to opening balance below if receivable summary lookup fails
    }

    const opBal = Number(customer.openingBalance || 0);
    const opType = String((customer as any).openingBalanceType || "DEBIT").toUpperCase();
    return opType === "CREDIT" ? -Math.abs(opBal) : Math.abs(opBal);
  },

  getCustomerOutstandingBalance: async (customerId: string): Promise<number> => {
    return creditCheckService.getCustomerLiveBalance(customerId);
  },

  hasOverdueInvoice: async (customerId: string): Promise<boolean> => {
    const today = new Date();
    const overdueInvoice = await prisma.salesInvoice.findFirst({
      where: {
        customerId,
        status: { not: "PAID" },
        dueDate: { lt: today },
      },
    });

    return !!overdueInvoice;
  },

  checkCustomerCredit: async (customerId: string, newOrderAmount: number) => {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { creditLimit: true },
    });

    if (!customer) {
      throw new ApiError(404, "Customer not found");
    }

    const creditLimit = Number(customer.creditLimit || 0);
    const outstanding = await creditCheckService.getCustomerLiveBalance(customerId);
    const totalExposure = outstanding + newOrderAmount;
    const noLimitAvailable = creditLimit <= 0 && outstanding >= 0;
    const withinLimit = !noLimitAvailable && totalExposure <= creditLimit;
    const exceededBy = withinLimit ? 0 : Math.max(0, totalExposure - creditLimit);

    const hasOverdue = await creditCheckService.hasOverdueInvoice(customerId);

    return {
      withinLimit,
      noLimitAvailable,
      hasOverdue,
      outstanding,
      creditLimit,
      remainingAmount: creditLimit - outstanding,
      exceededBy,
    };
  },

  /**
   * Hard-blocks Sales Order / Sales Invoice creation or edits when the customer
   * has no credit limit or exceeds their configured credit limit.
   */
  assertCreditLimitAllowed: async (
    customerId: string,
    documentTotal: number,
    options?: { originalAmount?: number; context?: "Sales Order" | "Sales Invoice" }
  ) => {
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { creditLimit: true },
    });
    if (!customer) {
      throw new ApiError(404, "Customer not found");
    }

    const creditLimit = Number(customer.creditLimit || 0);
    const currentBalance = await creditCheckService.getCustomerLiveBalance(customerId);
    const effectiveBalance = currentBalance - Number(options?.originalAmount || 0);
    const remainingAmount = creditLimit - effectiveBalance;
    const newClosingBalance = effectiveBalance + Number(documentTotal || 0);
    const exceededBy = newClosingBalance - creditLimit;
    const context = options?.context || "Sales Order";

    if (creditLimit <= 0 && effectiveBalance >= 0) {
      throw new ApiError(
        400,
        `No credit limit available for this customer (Credit Limit: ₹0.00). Cannot create ${context}.`
      );
    }

    if (Math.round(exceededBy * 100) > 0) {
      if (remainingAmount <= 0) {
        throw new ApiError(
          400,
          `Customer credit limit reached (Limit: ₹${fmtInr(creditLimit)}, Current Balance: ₹${fmtInr(effectiveBalance)}). No credit limit available to create ${context}.`
        );
      }
      throw new ApiError(
        400,
        `Credit limit exceeded by ₹${fmtInr(exceededBy)} (Limit: ₹${fmtInr(creditLimit)}, Available: ₹${fmtInr(remainingAmount)}). Cannot create ${context}.`
      );
    }
  },

  hasBlockingPendingOrder: async (customerId: string): Promise<{ blocked: boolean; blockingOrder?: { id: number; orderNo: string } }> => {
    const blockingOrder = await prisma.salesOrder.findFirst({
      where: {
        customerId,
        status: "PENDING_CUSTOMER_APPROVAL" as any,
      },
      select: {
        id: true,
        orderNo: true,
      },
    });

    return {
      blocked: !!blockingOrder,
      blockingOrder: blockingOrder || undefined,
    };
  },
};

export default creditCheckService;
