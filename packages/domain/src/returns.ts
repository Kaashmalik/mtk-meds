import { mulDivRound, type Paisa } from "./money";

/**
 * Sale-linked partial returns (Master §1 workflow 1, D-25).
 * Refunds are computed cumulatively: refund(all returned so far) - already refunded.
 * So several partial returns can never refund more, or less, than the original line.
 * Returned stock always goes to quarantine, independent of the refund decision.
 */

export interface OriginalLine {
  lineId: string;
  baseQuantity: number;
  net: Paisa;
}

export interface PriorReturn {
  lineId: string;
  baseQuantity: number;
  refund: Paisa;
}

export interface ReturnQuote {
  lineId: string;
  baseQuantity: number;
  refund: Paisa;
  remainingReturnable: number;
  destination: "quarantine";
}

export class ReturnError extends Error {
  override name = "ReturnError";
}

export function quoteReturn(line: OriginalLine, prior: readonly PriorReturn[], quantity: number): ReturnQuote {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new ReturnError("return quantity must be a positive whole number");
  const mine = prior.filter((p) => p.lineId === line.lineId);
  const returned = mine.reduce((a, p) => a + p.baseQuantity, 0);
  const refunded = mine.reduce((a, p) => a + p.refund, 0);
  const remaining = line.baseQuantity - returned;
  if (quantity > remaining) {
    throw new ReturnError(`only ${remaining} unit(s) of this line can still be returned`);
  }
  const cumulative = mulDivRound(line.net, returned + quantity, line.baseQuantity);
  return {
    lineId: line.lineId,
    baseQuantity: quantity,
    refund: cumulative - refunded,
    remainingReturnable: remaining - quantity,
    destination: "quarantine",
  };
}
