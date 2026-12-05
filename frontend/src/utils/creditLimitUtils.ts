export interface CreditLimitResult {
  exceededBy: number;
  remainingAmount: number;
}

/**
 * Checks whether adding `documentTotal` to a customer's current signed balance
 * exceeds their configured `creditLimit` (matching Sales Invoice logic).
 */
export function checkCustomerCreditLimit(
  customer: any | null | undefined,
  documentTotal: number,
  options?: { isEditMode?: boolean; originalAmount?: number }
): CreditLimitResult | false {
  if (!customer) return false;
  const creditLimit = Number(customer.creditLimit || 0);

  const rawOpenBal = Number(customer.balanceAmount ?? customer.netBalance ?? customer.openingBalance ?? 0);
  const rawBType = (customer.balanceType || customer.openingBalanceType || "").toString().toUpperCase();

  // Convert to signed balance: Dr is positive, Cr is negative
  let currentSignedBal = (rawBType.startsWith("C") ? -1 : 1) * rawOpenBal;

  if (options?.isEditMode && options?.originalAmount) {
    currentSignedBal -= options.originalAmount;
  }

  const newClosingBal = currentSignedBal + documentTotal;
  const exceededBy = newClosingBal - creditLimit;

  return exceededBy > 0 ? { exceededBy, remainingAmount: creditLimit - currentSignedBal } : false;
}
