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
exports.pruneHtmlForLlm = pruneHtmlForLlm;
const cheerio = __importStar(require("cheerio"));
function pruneHtmlForLlm(html) {
    const $ = cheerio.load(html);
    $("script,style,svg,iframe,noscript").remove();
    $("header,footer").remove();
    // common noisy blocks
    $("[aria-label*='related' i], [data-testid*='related' i]").remove();
    $("[class*='related' i], [id*='related' i]").remove();
    $("[class*='recommend' i], [id*='recommend' i]").remove();
    // shrink attributes
    $("*").each((_, el) => {
        const attribs = el.attribs ?? {};
        for (const k of Object.keys(attribs)) {
            if (k.startsWith("data-"))
                continue;
            if (k === "itemprop")
                continue;
            if (k === "href" || k === "src" || k === "alt")
                continue;
            if (k === "name" || k === "content" || k === "type")
                continue;
            delete attribs[k];
        }
    });
    return $("body").html() ?? $.root().html() ?? html;
}
