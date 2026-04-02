import * as cheerio from "cheerio";

export function pruneHtmlForLlm(html: string) {
  const $ = cheerio.load(html);
  $("script,style,svg,iframe,noscript").remove();
  $("header,footer").remove();
  // common noisy blocks
  $("[aria-label*='related' i], [data-testid*='related' i]").remove();
  $("[class*='related' i], [id*='related' i]").remove();
  $("[class*='recommend' i], [id*='recommend' i]").remove();
  // shrink attributes
  $("*").each((_, el) => {
    const attribs = (el as any).attribs ?? {};
    for (const k of Object.keys(attribs)) {
      if (k.startsWith("data-")) continue;
      if (k === "itemprop") continue;
      if (k === "href" || k === "src" || k === "alt") continue;
      if (k === "name" || k === "content" || k === "type") continue;
      delete attribs[k];
    }
  });
  return $("body").html() ?? $.root().html() ?? html;
}

