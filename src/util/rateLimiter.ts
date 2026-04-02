/**
 * DomainRateLimiter — throttle requests per domain.
 * Inspired by Crawl4AI's `enable_rate_limiting` pattern.
 *
 * Usage:
 *   const limiter = new DomainRateLimiter({ minDelayMs: 1500 });
 *   await limiter.acquire("jerseyloco.com");   // blocks if < 1500ms since last call
 *   await page.goto(url);
 */
export class DomainRateLimiter {
  private readonly minDelayMs: number;
  private readonly lastRequestAt = new Map<string, number>();

  constructor(opts: { minDelayMs?: number } = {}) {
    this.minDelayMs = opts.minDelayMs ?? 1500;
  }

  async acquire(domain: string): Promise<void> {
    const last = this.lastRequestAt.get(domain);
    if (last !== undefined) {
      const elapsed = Date.now() - last;
      if (elapsed < this.minDelayMs) {
        const wait = this.minDelayMs - elapsed;
        await sleep(wait);
      }
    }
    this.lastRequestAt.set(domain, Date.now());
  }

  /** How long (ms) until this domain can be fetched again. 0 = ready now. */
  timeUntilReady(domain: string): number {
    const last = this.lastRequestAt.get(domain);
    if (last === undefined) return 0;
    const elapsed = Date.now() - last;
    return Math.max(0, this.minDelayMs - elapsed);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
