"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyRuleConfig = applyRuleConfig;
const cheerio = __importStar(require("cheerio"));
function applyTransforms(value, transforms) {
    let current = value;
    for (const t of transforms) {
        if (t === "trim" && typeof current === "string") {
            current = current.trim();
        }
        else if (t === "cleanCurrencyToInt" && typeof current === "string") {
            const digits = current.replace(/[^\d]/g, "");
            current = digits ? parseInt(digits, 10) : null;
        }
        else if (t === "toAbsoluteUrl" && typeof current === "string") {
            current = current;
        }
        else if (t === "unique" && Array.isArray(current)) {
            current = Array.from(new Set(current));
        }
    }
    return current;
}
function extractWithCss(strategy, ctx) {
    const selector = strategy.selector;
    if (!selector)
        return null;
    const $ = cheerio.load(ctx.html);
    if (selector.includes("img")) {
        const urls = [];
        $(selector).each((_, el) => {
            const src = $(el).attr("src");
            if (src)
                urls.push(src);
        });
        return urls;
    }
    const text = $(selector).first().text();
    return text;
}
function applyRuleConfig(rule, ctx) {
    const result = { url: ctx.url };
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
