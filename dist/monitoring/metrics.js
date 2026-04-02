"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.metrics = void 0;
exports.resetMetrics = resetMetrics;
exports.metrics = {
    totalUrls: 0,
    passed: 0,
    failed: 0,
    nullPrice: 0,
    fallbackUsed: 0,
    networkUsed: 0,
    networkSucceeded: 0,
    networkFailed: 0,
    llmUsed: 0,
};
function resetMetrics() {
    exports.metrics.totalUrls = 0;
    exports.metrics.passed = 0;
    exports.metrics.failed = 0;
    exports.metrics.nullPrice = 0;
    exports.metrics.fallbackUsed = 0;
    exports.metrics.networkUsed = 0;
    exports.metrics.networkSucceeded = 0;
    exports.metrics.networkFailed = 0;
    exports.metrics.llmUsed = 0;
}
