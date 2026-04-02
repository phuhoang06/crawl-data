"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startFetchWorker = startFetchWorker;
const playwright_1 = require("playwright");
const metrics_1 = require("../monitoring/metrics");
const networkExtractor_1 = require("../extractors/networkExtractor");
const logger_1 = require("../util/logger");
async function startFetchWorker(inputQueue, outputQueue, opts) {
    const options = {
        timeoutMs: 45_000,
        networkPilotLimitPerDomain: 20,
        networkRetries: 3,
        logLevel: "info",
        ...opts,
    };
    const log = (0, logger_1.createLogger)(options.logLevel);
    const browser = await playwright_1.chromium.launch({ headless: true });
    const context = await browser.newContext();
    // Per-run counters: chỉ thử C cho 20 product/domain
    const networkAttemptsPerDomain = new Map();
    inputQueue.subscribe(async (msg) => {
        const { url, domain } = msg.payload;
        const page = await context.newPage();
        const startedAt = Date.now();
        let preExtractedProduct;
        const used = networkAttemptsPerDomain.get(domain) ?? 0;
        const canUseNetwork = used < options.networkPilotLimitPerDomain;
        try {
            log.info("FETCH_START", { domain, url, canUseNetwork, usedNetworkPilot: used });
            if (canUseNetwork) {
                networkAttemptsPerDomain.set(domain, used + 1);
                metrics_1.metrics.networkUsed += 1;
                let lastReason = "UNKNOWN";
                for (let attempt = 1; attempt <= options.networkRetries; attempt++) {
                    log.debug("NETWORK_TRY", { domain, url, attempt });
                    const res = await (0, networkExtractor_1.extractProductViaNetworkPilot)(context, page, url, {
                        timeoutMs: options.timeoutMs,
                        maxJsonResponses: 25,
                    });
                    if (res.ok) {
                        metrics_1.metrics.networkSucceeded += 1;
                        preExtractedProduct = res.product;
                        log.info("NETWORK_OK", { domain, url, sourceUrl: res.sourceUrl });
                        break;
                    }
                    lastReason = res.reason;
                    log.warn("NETWORK_FAIL", { domain, url, attempt, reason: lastReason });
                    // nhanh chóng retry khi lỗi tạm thời
                    await page.waitForTimeout(250 * attempt);
                }
                if (!preExtractedProduct) {
                    metrics_1.metrics.networkFailed += 1;
                    log.warn("NETWORK_GIVE_UP", { domain, url, reason: lastReason });
                }
            }
            // luôn lấy HTML để rule/case/LLM có dữ liệu fallback
            await page.goto(url, {
                waitUntil: "domcontentloaded",
                timeout: options.timeoutMs,
            });
            const html = await page.content();
            await outputQueue.publish({ url, domain, html, preExtractedProduct });
            log.info("FETCH_DONE", { domain, url, ms: Date.now() - startedAt, htmlBytes: html.length });
        }
        catch (e) {
            // bỏ qua lỗi từng URL; monitoring sẽ đếm ở downstream
            log.error("FETCH_ERROR", { domain, url, message: e?.message ?? "UNKNOWN" });
        }
        finally {
            await page.close();
        }
    });
    // best-effort cleanup on exit
    const cleanup = async () => {
        await context.close().catch(() => { });
        await browser.close().catch(() => { });
    };
    process.on("SIGINT", () => void cleanup());
    process.on("SIGTERM", () => void cleanup());
}
