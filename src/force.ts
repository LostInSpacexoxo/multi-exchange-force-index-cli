export const HOUR = 3_600_000;
export const PERIOD = 13;

export interface Candle {
  /** UTC hour start, in Unix milliseconds */
  start: number;
  close: number;
  /** Traded units of the base asset */
  volume: number;
}

export function invalidCandle(candle: Candle): string | undefined {
  if (!Number.isSafeInteger(candle.start) || candle.start % HOUR !== 0) return "invalid hour";
  if (!Number.isFinite(candle.close) || candle.close <= 0) return "missing or invalid close";
  if (!Number.isFinite(candle.volume) || candle.volume < 0) return "missing or invalid base volume";
}

function sign(value: number): "positive" | "negative" | "zero" {
  return value > 0 ? "positive" : value < 0 ? "negative" : "zero";
}

/** Latest force and EMA for consecutive, oldest-first closed hourly candles. */
export function forceIndex(candles: readonly Candle[]) {
  if (candles.length <= PERIOD) throw new RangeError("At least 14 candles required");
  let raw = 0;
  let ema13 = 0;
  for (const [i, candle] of candles.entries()) {
    const error = invalidCandle(candle);
    if (error) throw new RangeError(error);
    if (i === 0) continue;
    const previous = candles[i - 1];
    if (candle.start !== previous.start + HOUR) throw new RangeError("Expected consecutive hours");
    raw = (candle.close - previous.close) * candle.volume;
    if (Object.is(raw, -0)) raw = 0;
    if (i <= PERIOD) {
      ema13 += raw;
      if (i === PERIOD) ema13 /= PERIOD;
    } else {
      ema13 += (raw - ema13) * (2 / (PERIOD + 1));
    }
    if (!Number.isFinite(ema13)) throw new RangeError("Force index overflow");
  }
  return { raw, ema13, rawSign: sign(raw), ema13Sign: sign(ema13) };
}
