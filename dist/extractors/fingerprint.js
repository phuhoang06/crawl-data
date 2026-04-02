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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fingerprintHtml = fingerprintHtml;
const crypto_1 = __importDefault(require("crypto"));
const cheerio = __importStar(require("cheerio"));
function normalizeHtmlForFingerprint(html) {
    const $ = cheerio.load(html);
    $("script,style,svg,iframe,noscript,footer,header").remove();
    // remove noisy attributes
    $("[class]").removeAttr("class");
    $("[style]").removeAttr("style");
    $("[data-reactroot]").removeAttr("data-reactroot");
    // Build a lightweight “skeleton” string: tag paths + key attributes presence
    const parts = [];
    $("body *").each((_, el) => {
        const tag = el.tagName?.toLowerCase?.() ?? "";
        if (!tag)
            return;
        const attrs = el.attribs ?? {};
        const flags = [];
        for (const k of Object.keys(attrs)) {
            if (k === "id")
                continue;
            if (k.startsWith("data-"))
                flags.push("data-*");
            else if (k === "itemprop")
                flags.push("itemprop");
            else if (k === "aria-label")
                flags.push("aria-label");
            else if (k === "name")
                flags.push("name");
            else if (k === "type")
                flags.push(`type:${String(attrs[k]).slice(0, 12)}`);
        }
        parts.push(`${tag}${flags.length ? `[${flags.sort().join(",")}]` : ""}`);
    });
    return parts.join("|");
}
function fingerprintHtml(html) {
    const norm = normalizeHtmlForFingerprint(html);
    return crypto_1.default.createHash("sha1").update(norm).digest("hex");
}
