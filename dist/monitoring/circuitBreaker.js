"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateCircuit = evaluateCircuit;
function evaluateCircuit(domain, passed, failed, nullPrice, opts) {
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
