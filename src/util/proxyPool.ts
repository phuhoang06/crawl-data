/**
 * ProxyPool — Round-Robin proxy rotation.
 * Inspired by Crawl4AI's RoundRobinProxyStrategy.
 *
 * Proxy URL format: "http://user:pass@ip:port" or "http://ip:port"
 *
 * Usage:
 *   const pool = ProxyPool.fromEnv();          // reads PROXY_LIST env var
 *   const proxy = pool.getNext();              // null if no proxies
 *   // pass to Playwright: context({ proxy: { server: proxy } })
 *   pool.markFailed(proxy);                    // remove bad proxy
 */
export class ProxyPool {
  private readonly proxies: string[];
  private readonly failed = new Set<string>();
  private index = 0;

  constructor(proxies: string[]) {
    this.proxies = proxies.filter(Boolean);
  }

  /** Build from comma-separated PROXY_LIST env var. Returns empty pool if unset. */
  static fromEnv(): ProxyPool {
    const raw = process.env.PROXY_LIST ?? "";
    const list = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return new ProxyPool(list);
  }

  /** Build from a comma-separated string (e.g. from --proxy CLI flag). */
  static fromString(csv: string): ProxyPool {
    const list = csv
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return new ProxyPool(list);
  }

  /** Returns next active proxy URL, or null if pool is empty / all failed. */
  getNext(): string | null {
    const active = this.getActive();
    if (active.length === 0) return null;
    const proxy = active[this.index % active.length];
    this.index = (this.index + 1) % active.length;
    return proxy;
  }

  /** Mark a proxy as dead — it will be skipped in future getNext() calls. */
  markFailed(proxy: string): void {
    this.failed.add(proxy);
  }

  /** Returns the list of healthy proxies. */
  getActive(): string[] {
    return this.proxies.filter((p) => !this.failed.has(p));
  }

  get size(): number {
    return this.getActive().length;
  }

  get isEmpty(): boolean {
    return this.size === 0;
  }
}
