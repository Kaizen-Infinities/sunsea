// Module-level register for the "currently focused" ledger account on the active
// page. A data-entry page (e.g. Sales Invoice) sets it to the selected party's
// AccountLedger id so the global Ctrl+L shortcut can deep-link straight to that
// ledger's statement. Cleared on unmount / when no party is selected.
let currentLedgerId: number | null = null;

export function setCurrentLedgerContext(ledgerId: number | null): void {
  currentLedgerId = ledgerId == null ? null : Number(ledgerId);
}

export function getCurrentLedgerContext(): number | null {
  return currentLedgerId;
}
