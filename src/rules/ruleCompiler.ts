import type { ProfilerReport } from "../profiling/profiler";
import type { RuleConfig } from "../domain/ruleConfig";

let versionCounter = 1;

function baseStrategy(
  type: string,
  key: "selector" | "path" | "pattern",
  value: string,
  transforms: string[] = [],
) {
  return {
    type,
    [key]: value,
    transform: transforms,
  } as const;
}

// Mock LLM: sinh rule đơn giản dựa trên ProfilerReport, ưu tiên JSON-LD / API
export function compileRuleConfigFromProfiler(report: ProfilerReport): RuleConfig {
  const hasJsonLd = report.jsonLdDetected;
  const hasApi = report.candidateApis.length > 0;
  const strategies: Record<string, any> = {};

  if (hasJsonLd) {
    const jsonPathBase = "$.offers[0]";
    strategies.title = [
      baseStrategy("json_ld", "path", "$.name", []),
      baseStrategy("css", "selector", "h1[itemprop='name']", []),
    ];
    strategies.price = [
      baseStrategy("json_ld", "path", `${jsonPathBase}.price`, ["cleanCurrencyToInt"]),
      baseStrategy("css", "selector", "[data-testid='product-price']", ["cleanCurrencyToInt"]),
    ];
    strategies.images = [
      baseStrategy("json_ld", "path", "$.image[*]", ["toAbsoluteUrl", "unique"]),
      baseStrategy("css", "selector", "img[itemprop='image']", ["toAbsoluteUrl", "unique"]),
    ];
    strategies.variants = [baseStrategy("json_ld", "path", "$.offers[*]", [])];
  } else if (hasApi) {
    const firstApi = report.candidateApis[0];
    strategies.title = [
      baseStrategy("network_api", "path", firstApi.url, []),
      baseStrategy("css", "selector", "h1[itemprop='name']", []),
    ];
    strategies.price = [
      baseStrategy("network_api", "path", firstApi.url, ["cleanCurrencyToInt"]),
      baseStrategy("css", "selector", "[data-testid='product-price']", ["cleanCurrencyToInt"]),
    ];
    strategies.images = [
      baseStrategy("network_api", "path", firstApi.url, ["toAbsoluteUrl", "unique"]),
      baseStrategy("css", "selector", "img[itemprop='image']", ["toAbsoluteUrl", "unique"]),
    ];
    strategies.variants = [baseStrategy("network_api", "path", firstApi.url, [])];
  } else {
    strategies.title = [
      baseStrategy("css", "selector", "h1[itemprop='name']", []),
      baseStrategy("css", "selector", "h1[data-testid='product-title']", []),
    ];
    strategies.price = [
      baseStrategy("css", "selector", "[data-testid='product-price']", ["cleanCurrencyToInt"]),
      baseStrategy("css", "selector", "span[itemprop='price']", ["cleanCurrencyToInt"]),
    ];
    strategies.images = [
      baseStrategy("css", "selector", "img[itemprop='image']", ["toAbsoluteUrl", "unique"]),
      baseStrategy("css", "selector", "img[data-testid='product-image']", ["toAbsoluteUrl", "unique"]),
    ];
    strategies.variants = [baseStrategy("css", "selector", "[data-testid='product-variant']", [])];
  }

  return {
    domain: report.domain,
    version: `v${versionCounter++}`,
    strategies: strategies as any,
    selectorPolicy: {
      forbidClassLike: ["mt-", "flex", "grid", "px-", "py-"],
      preferAttributes: ["data-", "itemprop"],
    },
  };
}

