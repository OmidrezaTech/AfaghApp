/** UI-only rules. The backend still authorizes and validates every operation. */
export function requiresCustomerReview(status: string): boolean {
  return status === "invoiced" || status === "delivered";
}

export function validSettlementAmount(amount: number, balance: number): boolean {
  return Number.isSafeInteger(amount) && amount > 0 && Number.isFinite(balance) && amount <= balance;
}
