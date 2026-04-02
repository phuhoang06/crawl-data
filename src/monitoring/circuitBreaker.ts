export type CircuitBreakerResult = {
  domain: string;
  open: boolean;
  reason?: string;
};

export function evaluateCircuit(
  domain: string,
  passed: number,
  failed: number,
  nullPrice: number,
  opts: { nullPriceThreshold: number; minUrls: number },
): CircuitBreakerResult {
  const total = passed + failed;
  if (total < opts.minUrls) {
    return { domain, open: false, reason: "INSUFFICIENT_SAMPLE" };
  }
  const nullPriceRate = total === 0 ? 0 : nullPrice / total;
  if (nullPriceRate >= opts.nullPriceThreshold) {
    return { domain, open: true, reason: `NULL_PRICE_RATE_${nullPriceRate.toFixed(2)}` };
  }
  return { domain, open: false };
}

