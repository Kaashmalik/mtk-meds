import { sum, type Paisa } from "./money";

/** One-screen shift close (gap analysis §4). Every non-zero variance needs a reason. */
export interface ShiftFigures {
  openingFloat: Paisa;
  cashSales: Paisa;
  cashRefunds: Paisa;
  cashPayouts: Paisa;
  countedCash: Paisa;
  qrTotal: Paisa;
  qrUnverified: Paisa;
  creditGiven: Paisa;
}

export interface ShiftClose {
  expectedCash: Paisa;
  variance: Paisa;
  needsReason: boolean;
  qrPendingVerification: Paisa;
  creditGiven: Paisa;
  canClose: (reason?: string) => boolean;
}

export function closeShift(f: ShiftFigures): ShiftClose {
  const expectedCash = sum([f.openingFloat, f.cashSales, -f.cashRefunds, -f.cashPayouts]);
  const variance = f.countedCash - expectedCash;
  const needsReason = variance !== 0;
  return {
    expectedCash,
    variance,
    needsReason,
    qrPendingVerification: f.qrUnverified,
    creditGiven: f.creditGiven,
    canClose: (reason) => !needsReason || (reason?.trim().length ?? 0) >= 5,
  };
}
