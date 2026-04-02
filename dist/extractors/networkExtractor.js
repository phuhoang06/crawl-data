"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractProductViaNetworkPilot = extractProductViaNetworkPilot;
function isProbablyUrl(x) {
    return typeof x === "string" && /^https?:\/\//i.test(x);
}
function* walkJson(node) {
    if (node && typeof node === "object") {
        yield node;
        if (Array.isArray(node)) {
            for (const x of node)
                yield* walkJson(x);
        }
        else {
            for (const v of Object.values(node))
                yield* walkJson(v);
        }
    }
}
function pickFirstString(obj, keys) {
    for (const k of keys) {
        const v = obj?.[k];
        if (typeof v === "string" && v.trim())
            return v.trim();
    }
    return null;
}
function pickFirstNumberLike(obj, keys) {
    for (const k of keys) {
        const v = obj?.[k];
        if (typeof v === "number" && Number.isFinite(v))
            return v;
        if (typeof v === "string") {
            const digits = v.replace(/[^\d]/g, "");
            if (digits)
                return parseInt(digits, 10);
        }
    }
    return null;
}
function pickImages(obj) {
    const v = obj?.image ?? obj?.images ?? obj?.media;
    const out = [];
    if (isProbablyUrl(v))
        out.push(v);
    if (Array.isArray(v)) {
        for (const x of v)
            if (isProbablyUrl(x))
                out.push(x);
        for (const x of v)
            if (x && typeof x === "object" && isProbablyUrl(x.url))
                out.push(x.url);
    }
    if (v && typeof v === "object" && isProbablyUrl(v.url))
        out.push(v.url);
    return Array.from(new Set(out));
}
function tryBuildProductFromUnknownJson(json, url) {
    // Prefer JSON-LD Product if present
    for (const node of walkJson(json)) {
        const type = node?.["@type"] ?? node?.type;
        if (type === "Product" || (Array.isArray(type) && type.includes("Product"))) {
            const title = pickFirstString(node, ["name", "title"]);
            const images = pickImages(node);
            const offers = node?.offers;
            let price = null;
            if (offers) {
                if (Array.isArray(offers) && offers.length)
                    price = pickFirstNumberLike(offers[0], ["price", "priceValue"]);
                else
                    price = pickFirstNumberLike(offers, ["price", "priceValue"]);
            }
            if (title && price && images.length) {
                return { url, title, price: Math.trunc(price), images, variants: [] };
            }
        }
    }
    // Heuristic: find any object that looks like a product
    for (const node of walkJson(json)) {
        const title = pickFirstString(node, ["title", "name", "productName"]);
        const price = pickFirstNumberLike(node, ["price", "salePrice", "finalPrice", "minPrice", "maxPrice"]);
        const images = pickImages(node);
        if (title && price && images.length) {
            return { url, title, price: Math.trunc(price), images, variants: [] };
        }
    }
    return null;
}
async function extractProductViaNetworkPilot(ctx, page, url, opts) {
    const candidates = [];
    const seen = new Set();
    const onResponse = async (res) => {
        try {
            const ct = res.headers()?.["content-type"] ?? "";
            if (!/application\/json|text\/json|\+json/i.test(ct))
                return;
            const resUrl = res.url();
            if (seen.has(resUrl))
                return;
            if (candidates.length >= opts.maxJsonResponses)
                return;
            seen.add(resUrl);
            const json = await res.json().catch(() => null);
            if (!json)
                return;
            candidates.push({ url: resUrl, body: json });
        }
        catch {
            // ignore
        }
    };
    page.on("response", onResponse);
    try {
        await page.route("**/*", (route) => {
            const type = route.request().resourceType();
            if (type === "image" || type === "stylesheet" || type === "font" || type === "media") {
                return route.abort();
            }
            return route.continue();
        });
        await page.goto(url, { waitUntil: "networkidle", timeout: opts.timeoutMs });
        // give a little time for late XHR
        await page.waitForTimeout(750);
        for (const c of candidates) {
            const product = tryBuildProductFromUnknownJson(c.body, url);
            if (product)
                return { ok: true, product, sourceUrl: c.url };
        }
        return { ok: false, reason: "NO_PRODUCT_SHAPED_JSON_FOUND" };
    }
    catch (e) {
        return { ok: false, reason: e?.message ? `NAV_OR_PARSE_ERROR:${e.message}` : "NAV_OR_PARSE_ERROR" };
    }
    finally {
        page.off("response", onResponse);
    }
}
