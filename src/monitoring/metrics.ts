export const metrics = {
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

export function resetMetrics() {
  metrics.totalUrls = 0;
  metrics.passed = 0;
  metrics.failed = 0;
  metrics.nullPrice = 0;
  metrics.fallbackUsed = 0;
  metrics.networkUsed = 0;
  metrics.networkSucceeded = 0;
  metrics.networkFailed = 0;
  metrics.llmUsed = 0;
}

