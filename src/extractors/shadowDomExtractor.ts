import type { Page } from "playwright";
import { createLogger, type LogLevel } from "../util/logger";

/**
 * ShadowDomExtractor — flattens Shadow DOM into the light DOM.
 * Inspired by Crawl4AI's `flatten_shadow_dom=True`.
 *
 * Why this matters:
 *   Shopify Hydrogen 2.0, Lit, Stencil, Shoelace-based storefronts keep
 *   all product data inside Shadow Roots — Cheerio and normal querySelector
 *   cannot see it. This extractor injects a recursive JS script that copies
 *   shadow innerHTML into the light DOM before HTML capture.
 *
 * Usage:
 *   const html = await ShadowDomExtractor.flatten(page);
 *   // OR check first:
 *   if (ShadowDomExtractor.hasWebComponents(rawHtml)) {
 *     const html = await ShadowDomExtractor.flatten(page);
 *   }
 */
export class ShadowDomExtractor {
  /**
   * Detect if HTML contains custom elements (e.g. <product-card>, <my-component>).
   * Custom element tags always contain a hyphen per the W3C spec.
   */
  static hasWebComponents(html: string): boolean {
    return /<[a-z][a-z0-9]*-[a-z0-9-]+[\s/>]/i.test(html);
  }

  /**
   * Inject a recursive JS script that flattens all Shadow Roots into the light DOM,
   * then returns the full page HTML with shadow content visible.
   */
  static async flatten(page: Page, opts: { logLevel?: LogLevel } = {}): Promise<string> {
    const log = createLogger(opts.logLevel ?? "info");

    try {
      const html = await page.evaluate(() => {
        function flattenRoot(root: Document | ShadowRoot | Element): void {
          // Iterate all elements in this root
          const walker = document.createTreeWalker(
            root as Node,
            // NodeFilter.SHOW_ELEMENT
            0x1,
          );

          const elements: Element[] = [];
          let node: Node | null = walker.nextNode();
          while (node) {
            elements.push(node as Element);
            node = walker.nextNode();
          }

          for (const el of elements) {
            if (el.shadowRoot) {
              // Recursively flatten nested shadow roots first
              flattenRoot(el.shadowRoot);
              // Then copy shadow root content into the host element
              const slot = document.createElement("div");
              slot.setAttribute("data-shadow-flattened", "true");
              slot.innerHTML = el.shadowRoot.innerHTML;
              el.appendChild(slot);
            }
          }
        }

        flattenRoot(document);
        return document.documentElement.outerHTML;
      });

      log.info("SHADOW_DOM_FLATTENED", { htmlBytes: html.length });
      return html;
    } catch (err: any) {
      log.error("SHADOW_DOM_FLATTEN_ERROR", { message: err?.message });
      // Fallback to regular HTML if script injection fails
      return page.content();
    }
  }
}
