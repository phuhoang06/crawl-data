import * as cheerio from "cheerio";
import type { RuleConfig, Strategy, TransformName } from "../domain/ruleConfig";

type ApplyCtx = { html: string; url: string };

function applyTransforms(value: unknown, transforms: TransformName[]) {
  let current: unknown = value;
  for (const t of transforms) {
    if (t === "trim" && typeof current === "string") {
      current = current.trim();
    } else if (t === "cleanCurrencyToInt" && typeof current === "string") {
      const digits = current.replace(/[^\d]/g, "");
      current = digits ? parseInt(digits, 10) : null;
    } else if (t === "toAbsoluteUrl" && typeof current === "string") {
      current = current;
    } else if (t === "unique" && Array.isArray(current)) {
      current = Array.from(new Set(current));
    }
  }
  return current;
}

function extractWithCss(strategy: Strategy, ctx: ApplyCtx) {
  const selector = strategy.selector;
  if (!selector) return null;
  const $ = cheerio.load(ctx.html);

  if (selector.includes("img")) {
    const urls: string[] = [];
    $(selector).each((_, el) => {
      const src = $(el).attr("src");
      if (src) urls.push(src);
    });
    return urls;
  }

  const text = $(selector).first().text();
  return text;
}

export function applyRuleConfig(rule: RuleConfig, ctx: ApplyCtx) {
  const result: Record<string, unknown> = { url: ctx.url };

  const titleStrategies = rule.strategies.title || [];
  for (const s of titleStrategies) {
    if (s.type === "css") {
      const raw = extractWithCss(s, ctx);
      const v = applyTransforms(raw, s.transform);
      if (typeof v === "string" && v.trim().length > 0) {
        result.title = v;
        break;
      }
    }
  }

  const priceStrategies = rule.strategies.price || [];
  for (const s of priceStrategies) {
    if (s.type === "css") {
      const raw = extractWithCss(s, ctx);
      const v = applyTransforms(raw, s.transform);
      if (typeof v === "number" && v > 0) {
        result.price = v;
        break;
      }
    }
  }

  const imageStrategies = rule.strategies.images || [];
  for (const s of imageStrategies) {
    if (s.type === "css") {
      const raw = extractWithCss(s, ctx);
      const v = applyTransforms(raw, s.transform);
      if (Array.isArray(v) && v.length > 0) {
        result.images = v;
        break;
      }
    }
  }

  // variants sẽ được implement sau khi có API/json cụ thể
  return result;
}

