import pLimit from "p-limit";
import type { Product } from "../domain/productSchema";

export type UrlHandler = (url: string) => Promise<Product | null>;

export interface SemaphoreRunnerOpts {
  /** Max concurrent requests. Default: 3 */
  concurrency?: number;
  /** Called after each URL completes (success or failure). */
  onProgress?: (done: number, total: number, url: string) => void;
}

/**
 * SemaphoreRunner — runs N URLs in parallel with a hard concurrency cap.
 * Inspired by Crawl4AI's SemaphoreDispatcher / arun_many(max_concurrent=N).
 *
 * Usage:
 *   const runner = new SemaphoreRunner({ concurrency: 3 });
 *   const products = await runner.run(urls, async (url) => fetchProduct(url));
 */
export class SemaphoreRunner {
  private readonly concurrency: number;
  private readonly onProgress?: SemaphoreRunnerOpts["onProgress"];

  constructor(opts: SemaphoreRunnerOpts = {}) {
    this.concurrency = opts.concurrency ?? 3;
    this.onProgress = opts.onProgress;
  }

  async run(urls: string[], handler: UrlHandler): Promise<Array<Product | null>> {
    const limit = pLimit(this.concurrency);
    const total = urls.length;
    let done = 0;

    const tasks = urls.map((url) =>
      limit(async () => {
        try {
          const result = await handler(url);
          done++;
          this.onProgress?.(done, total, url);
          return result;
        } catch (err) {
          done++;
          this.onProgress?.(done, total, url);
          return null;
        }
      }),
    );

    return Promise.all(tasks);
  }
}
