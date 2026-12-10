export interface CreditLimitResult {
  exceededBy: number;
  remainingAmount: number;
  creditLimit: number;
  currentBalance: number;
  noLimitAvailable: boolean;
  message: string;
}

const fmtInr = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Checks whether adding `documentTotal` to a customer's current signed balance
 * exceeds their configured `creditLimit` or if the customer has no credit limit available.
 */
export function checkCustomerCreditLimit(
  customer: any | null | undefined,
  documentTotal: number,
  options?: { isEditMode?: boolean; originalAmount?: number }
): CreditLimitResult | false {
  if (!customer) return false;
  const creditLimit = Number(customer.creditLimit || 0);

  let currentSignedBal: number;
  if (typeof customer.netBalance === "number" && Number.isFinite(customer.netBalance)) {
    currentSignedBal = customer.netBalance;
  } else {
    const rawOpenBal = Number(customer.balanceAmount ?? customer.openingBalance ?? 0);
    const rawBType = (customer.balanceType || customer.openingBalanceType || "").toString().toUpperCase();
    currentSignedBal = (rawBType.startsWith("C") ? -1 : 1) * rawOpenBal;
  }

  if (options?.isEditMode && options?.originalAmount) {
    currentSignedBal -= options.originalAmount;
  }

  const remainingAmount = creditLimit - currentSignedBal;
  const newClosingBal = currentSignedBal + documentTotal;
  const exceededBy = Math.max(0, newClosingBal - creditLimit);
  const noLimitAvailable = (creditLimit <= 0 && currentSignedBal >= 0) || remainingAmount <= 0;

  if (noLimitAvailable || Math.round(exceededBy * 100) > 0) {
    let message: string;
    if (creditLimit <= 0 && currentSignedBal >= 0) {
      message = "No credit limit available for this customer (Credit Limit: ₹0.00).";
    } else if (remainingAmount <= 0) {
      message = `No credit limit available — Credit Limit: ₹${fmtInr(creditLimit)}, Current Balance: ₹${fmtInr(currentSignedBal)}.`;
    } else {
      message = `Credit limit exceeded by ₹${fmtInr(exceededBy)} (Limit: ₹${fmtInr(creditLimit)}, Available: ₹${fmtInr(remainingAmount)}).`;
    }
    return {
      exceededBy,
      remainingAmount,
      creditLimit,
      currentBalance: currentSignedBal,
      noLimitAvailable,
      message,
    };
  }

  return false;
}
