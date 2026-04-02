"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startFallbackWorker = startFallbackWorker;
const metrics_1 = require("../monitoring/metrics");
const productSchema_1 = require("../domain/productSchema");
const domPrune_1 = require("../extractors/domPrune");
const llmExtractor_1 = require("../extractors/llmExtractor");
const fingerprint_1 = require("../extractors/fingerprint");
const caseStore_1 = require("../cases/caseStore");
const ruleEngine_1 = require("../parser/ruleEngine");
const logger_1 = require("../util/logger");
function buildPromptTemplateFromHtml(htmlSnippet) {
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
function maybeDeriveSimpleRuleFromLlmRaw(raw, fingerprint) {
    // Nếu LLM trả thêm selectors thì lưu; còn không thì bỏ qua.
    const sel = raw?.selectors;
    if (!sel || typeof sel !== "object")
        return null;
    const titleSel = typeof sel.title === "string" ? sel.title : null;
    const priceSel = typeof sel.price === "string" ? sel.price : null;
    const imagesSel = typeof sel.images === "string" ? sel.images : null;
    if (!titleSel || !priceSel || !imagesSel)
        return null;
    return {
        domain: `case:${fingerprint}`,
        version: "v1",
        strategies: {
            title: [{ type: "css", selector: titleSel, transform: ["trim"] }],
            price: [{ type: "css", selector: priceSel, transform: ["cleanCurrencyToInt"] }],
            images: [{ type: "css", selector: imagesSel, transform: ["toAbsoluteUrl", "unique"] }],
            variants: [{ type: "css", selector: "[data-testid='product-variant']", transform: [] }],
        },
        selectorPolicy: {
            forbidClassLike: ["mt-", "flex", "grid", "px-", "py-"],
            preferAttributes: ["data-", "itemprop"],
        },
    };
}
async function runFallback(job) {
    const pruned = (0, domPrune_1.pruneHtmlForLlm)(job.html);
    const fp = (0, fingerprint_1.fingerprintHtml)(pruned);
    const cases = await (0, caseStore_1.loadCases)(job.domain);
    const best = (0, caseStore_1.findBestCase)(cases, fp);
    // Tier 1: case-rule (0 LLM)
    if (best.rule && best.rule.ruleConfig) {
        try {
            const partial = (0, ruleEngine_1.applyRuleConfig)(best.rule.ruleConfig, {
                html: job.html,
                url: job.url,
            });
            const product = productSchema_1.ProductSchema.parse(partial);
            return { ok: true, product, source: "case-rule" };
        }
        catch {
            // fallthrough
        }
    }
    metrics_1.metrics.fallbackUsed += 1;
    metrics_1.metrics.llmUsed += 1;
    // Tier 2: case-prompt (LLM rẻ hơn)
    if (best.prompt) {
        const { product, rawJson } = await (0, llmExtractor_1.extractProductWithLlm)({
            html: pruned,
            url: job.url,
            promptTemplate: best.prompt.promptTemplate,
        });
        if (product)
            return { ok: true, product, source: "case-prompt" };
        void rawJson;
    }
    // Tier 3: full LLM lần đầu
    const { product, rawJson } = await (0, llmExtractor_1.extractProductWithLlm)({ html: pruned, url: job.url });
    if (!product) {
        return { ok: false, errors: ["LLM_EXTRACTION_FAILED_OR_INVALID_SCHEMA"] };
    }
    // Lưu case để lần sau tiết kiệm
    const promptTemplate = buildPromptTemplateFromHtml(pruned.slice(0, 5000));
    await (0, caseStore_1.upsertPromptCase)(job.domain, fp, promptTemplate);
    const ruleFromSelectors = maybeDeriveSimpleRuleFromLlmRaw(rawJson, fp);
    if (ruleFromSelectors) {
        await (0, caseStore_1.upsertRuleCase)(job.domain, fp, ruleFromSelectors);
    }
    return { ok: true, product, source: "llm-full" };
}
async function startFallbackWorker(dlq, results, runReport, maxPerDomainPerRun, opts) {
    const log = (0, logger_1.createLogger)(opts?.logLevel ?? "info");
    const usedPerDomain = new Map();
    dlq.subscribe(async (msg) => {
        const payload = msg.payload;
        const used = usedPerDomain.get(payload.domain) ?? 0;
        if (used >= maxPerDomainPerRun)
            return;
        usedPerDomain.set(payload.domain, used + 1);
        const startedAt = Date.now();
        log.info("FALLBACK_START", { domain: payload.domain, url: payload.url, used, limit: maxPerDomainPerRun });
        const res = await runFallback(payload);
        if (res.ok) {
            results.push({ url: payload.url, domain: payload.domain, ok: true, source: res.source });
            runReport.passed += 1;
            metrics_1.metrics.passed += 1;
            if (res.product.price === 0) {
                runReport.nullPrice += 1;
                metrics_1.metrics.nullPrice += 1;
            }
            log.info("FALLBACK_OK", {
                domain: payload.domain,
                url: payload.url,
                source: res.source,
                ms: Date.now() - startedAt,
            });
        }
        else {
            results.push({ url: payload.url, domain: payload.domain, ok: false, errors: res.errors });
            runReport.failed += 1;
            metrics_1.metrics.failed += 1;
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
    });
}
