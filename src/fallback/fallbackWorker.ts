import type { InMemoryQueue } from "../queue/inMemoryQueue";
import { metrics } from "../monitoring/metrics";
import { ProductSchema, type Product } from "../domain/productSchema";
import { pruneHtmlForLlm } from "../extractors/domPrune";
import { extractProductWithLlm } from "../extractors/llmExtractor";
import { fingerprintHtml } from "../extractors/fingerprint";
import { loadCases, findBestCase, upsertPromptCase, upsertRuleCase } from "../cases/caseStore";
import { applyRuleConfig } from "../parser/ruleEngine";
import type { RuleConfig } from "../domain/ruleConfig";
import { createLogger, type LogLevel } from "../util/logger";

export type FallbackJob = {
  url: string;
  domain: string;
  html: string;
};

type FallbackResult =
  | { ok: true; product: Product; source: "case-rule" | "case-prompt" | "llm-full" }
  | { ok: false; errors: string[] };

function buildPromptTemplateFromHtml(htmlSnippet: string) {
  // Template ngắn: nhắc các anchors phổ biến; không nhét HTML ví dụ để khỏi phình
  const anchors = [
    "ưu tiên JSON-LD nếu có trong HTML",
    "ưu tiên thẻ h1 cho title",
    "price thường nằm gần ký hiệu tiền tệ hoặc data-testid/product-price",
    "images ưu tiên các img chính trong gallery",
  ].join("; ");
  return [
    "Bạn đã từng thấy layout này. Hãy trích xuất theo đúng schema.",
    `Gợi ý anchors: ${anchors}`,
    "Chỉ trả JSON.",
    "Lưu ý: Nếu có nhiều giá, chọn giá bán hiện tại (sale/final).",
    "",
    "HTML (đã prune) sẽ được đưa bên dưới.",
  ].join("\n");
}

function maybeDeriveSimpleRuleFromLlmRaw(raw: any, fingerprint: string): RuleConfig | null {
  // Nếu LLM trả thêm selectors thì lưu; còn không thì bỏ qua.
  const sel = raw?.selectors;
  if (!sel || typeof sel !== "object") return null;
  const titleSel = typeof sel.title === "string" ? sel.title : null;
  const priceSel = typeof sel.price === "string" ? sel.price : null;
  const imagesSel = typeof sel.images === "string" ? sel.images : null;
  if (!titleSel || !priceSel || !imagesSel) return null;

  return {
    domain: `case:${fingerprint}`,
    version: "v1",
    strategies: {
      title: [{ type: "css", selector: titleSel, transform: ["trim"] }],
      price: [{ type: "css", selector: priceSel, transform: ["cleanCurrencyToInt"] }],
      images: [{ type: "css", selector: imagesSel, transform: ["toAbsoluteUrl", "unique"] }],
      variants: [{ type: "css", selector: "[data-testid='product-variant']", transform: [] }],
    } as any,
    selectorPolicy: {
      forbidClassLike: ["mt-", "flex", "grid", "px-", "py-"],
      preferAttributes: ["data-", "itemprop"],
    },
  };
}

async function runFallback(job: FallbackJob): Promise<FallbackResult> {
  const pruned = pruneHtmlForLlm(job.html);
  const fp = fingerprintHtml(pruned);

  const cases = await loadCases(job.domain);
  const best = findBestCase(cases, fp);

  // Tier 1: case-rule (0 LLM)
  if (best.rule && (best.rule as any).ruleConfig) {
    try {
      const partial = applyRuleConfig((best.rule as any).ruleConfig as RuleConfig, {
        html: job.html,
        url: job.url,
      });
      const product = ProductSchema.parse(partial);
      return { ok: true, product, source: "case-rule" };
    } catch {
      // fallthrough
    }
  }

  metrics.fallbackUsed += 1;
  metrics.llmUsed += 1;

  // Tier 2: case-prompt (LLM rẻ hơn)
  if (best.prompt) {
    const { product, rawJson } = await extractProductWithLlm({
      html: pruned,
      url: job.url,
      promptTemplate: best.prompt.promptTemplate,
    });
    if (product) return { ok: true, product, source: "case-prompt" };
    void rawJson;
  }

  // Tier 3: full LLM lần đầu
  const { product, rawJson } = await extractProductWithLlm({ html: pruned, url: job.url });
  if (!product) {
    return { ok: false, errors: ["LLM_EXTRACTION_FAILED_OR_INVALID_SCHEMA"] };
  }

  // Lưu case để lần sau tiết kiệm
  const promptTemplate = buildPromptTemplateFromHtml(pruned.slice(0, 5000));
  await upsertPromptCase(job.domain, fp, promptTemplate);

  const ruleFromSelectors = maybeDeriveSimpleRuleFromLlmRaw(rawJson, fp);
  if (ruleFromSelectors) {
    await upsertRuleCase(job.domain, fp, ruleFromSelectors);
  }

  return { ok: true, product, source: "llm-full" };
}

export async function startFallbackWorker(
  dlq: InMemoryQueue<FallbackJob>,
  results: Array<{ url: string; domain: string; ok: boolean; errors?: string[]; source?: string }>,
  extractedProducts: Array<any>,
  runReport: any,
  maxPerDomainPerRun: number,
  opts?: Partial<{ logLevel: LogLevel }>,
) {
  const log = createLogger(opts?.logLevel ?? "info");
  const usedPerDomain = new Map<string, number>();
  dlq.subscribe(async (msg) => {
    const payload = msg.payload;
    const used = usedPerDomain.get(payload.domain) ?? 0;
    if (used >= maxPerDomainPerRun) return;
    usedPerDomain.set(payload.domain, used + 1);

    const startedAt = Date.now();
    try {
      const res = await runFallback(payload);
      if (res.ok) {
        results.push({ url: payload.url, domain: payload.domain, ok: true, source: res.source });
        extractedProducts.push(res.product);
        runReport.passed += 1;
        metrics.passed += 1;
        if (res.product.price === 0) {
          runReport.nullPrice += 1;
          metrics.nullPrice += 1;
        }
        log.info("FALLBACK_OK", {
          domain: payload.domain,
          url: payload.url,
          source: res.source,
          ms: Date.now() - startedAt,
        });
      } else {
        results.push({ url: payload.url, domain: payload.domain, ok: false, errors: res.errors });
        runReport.failed += 1;
        metrics.failed += 1;
        runReport.failures.push({
          url: payload.url,
          errors: res.errors.map((e) => ({ field: "fallback", message: e })),
        });
        log.warn("FALLBACK_FAIL", {
          domain: payload.domain,
          url: payload.url,
          ms: Date.now() - startedAt,
          errors: res.errors,
        });
      }
    } catch (e: any) {
      log.error("FALLBACK_CRITICAL_ERROR", {
        domain: payload.domain,
        url: payload.url,
        message: e?.message ?? "UNKNOWN",
      });
      runReport.failed += 1;
      metrics.failed += 1;
    }
  });
}

