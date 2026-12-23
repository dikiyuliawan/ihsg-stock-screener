/**
 * Official IDX (Bursa Efek Indonesia) Price Fraction / Tick Size Rules:
 * - < Rp 200          -> Rp 1
 * - Rp 200 - < 500    -> Rp 2
 * - Rp 500 - < 2,000  -> Rp 5
 * - Rp 2,000 - < 5,000-> Rp 10
 * - >= Rp 5,000       -> Rp 25
 */
export function getIdxTickSize(price: number): number {
  if (!Number.isFinite(price) || price < 200) return 1;
  if (price < 500) return 2;
  if (price < 2000) return 5;
  if (price < 5000) return 10;
  return 25;
}

export type RoundMode = "nearest" | "floor" | "ceil";

/**
 * Rounds an arbitrary technical price level to a valid IDX tick price.
 * Respects boundary transitions (e.g. stepping down from 500 goes to 498, not 495).
 */
export function roundIdxPrice(
  price: number,
  mode: RoundMode = "nearest"
): number {
  if (!Number.isFinite(price) || price <= 1) return 1;

  const tick = getIdxTickSize(price);
  let rounded: number;
  if (mode === "floor") {
    rounded = Math.floor(price / tick) * tick;
  } else if (mode === "ceil") {
    rounded = Math.ceil(price / tick) * tick;
  } else {
    rounded = Math.round(price / tick) * tick;
  }

  // Handle downward boundary crossing (e.g., 500 -> floor of 499 is tick 2 -> 498)
  if (rounded < 1) return 1;
  const checkTick = getIdxTickSize(rounded);
  if (rounded % checkTick !== 0) {
    if (mode === "floor") {
      rounded = Math.floor(rounded / checkTick) * checkTick;
    } else if (mode === "ceil") {
      rounded = Math.ceil(rounded / checkTick) * checkTick;
    } else {
      rounded = Math.round(rounded / checkTick) * checkTick;
    }
  }

  return Math.max(1, rounded);
}

/**
 * Steps a valid IDX price up or down by `ticks` valid IDX price steps.
 */
export function stepIdxTicks(price: number, ticks: number): number {
  let current = roundIdxPrice(price, "nearest");
  const steps = Math.abs(Math.trunc(ticks));
  const dir = ticks >= 0 ? 1 : -1;

  for (let i = 0; i < steps; i++) {
    if (dir > 0) {
      current += getIdxTickSize(current);
    } else {
      // Look 1 rupiah below to use lower bracket tick when sitting exactly on a boundary
      const lowerTick = getIdxTickSize(Math.max(1, current - 1));
      current = Math.max(1, current - lowerTick);
    }
  }
  return current;
}
