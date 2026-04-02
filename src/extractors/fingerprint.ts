import crypto from "crypto";
import * as cheerio from "cheerio";

function normalizeHtmlForFingerprint(html: string) {
  const $ = cheerio.load(html);
  $("script,style,svg,iframe,noscript,footer,header").remove();
  // remove noisy attributes
  $("[class]").removeAttr("class");
  $("[style]").removeAttr("style");
  $("[data-reactroot]").removeAttr("data-reactroot");

  // Build a lightweight “skeleton” string: tag paths + key attributes presence
  const parts: string[] = [];
  $("body *").each((_, el) => {
    const tag = (el as any).tagName?.toLowerCase?.() ?? "";
    if (!tag) return;
    const attrs = (el as any).attribs ?? {};
    const flags: string[] = [];
    for (const k of Object.keys(attrs)) {
      if (k === "id") continue;
      if (k.startsWith("data-")) flags.push("data-*");
      else if (k === "itemprop") flags.push("itemprop");
      else if (k === "aria-label") flags.push("aria-label");
      else if (k === "name") flags.push("name");
      else if (k === "type") flags.push(`type:${String(attrs[k]).slice(0, 12)}`);
    }
    parts.push(`${tag}${flags.length ? `[${flags.sort().join(",")}]` : ""}`);
  });
  return parts.join("|");
}

export function fingerprintHtml(html: string) {
  const norm = normalizeHtmlForFingerprint(html);
  return crypto.createHash("sha1").update(norm).digest("hex");
}

