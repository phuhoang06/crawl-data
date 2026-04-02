import { chromium } from "playwright";

export type CandidateApi = { url: string; method: string; contentType: string };

export type ProfilerReport = {
  domain: string;
  sampledUrls: string[];
  robotsTxtUrl?: string;
  sitemapUrls: string[];
  jsonLdDetected: boolean;
  candidateApis: CandidateApi[];
  notes: string[];
};

async function safeGoto(page: any, url: string, timeoutMs: number) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
}

function normalizeDomain(domain: string) {
  return domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

function buildUrl(domain: string, path: string) {
  const d = normalizeDomain(domain);
  return `https://${d}${path.startsWith("/") ? path : `/${path}`}`;
}

async function tryFetchText(url: string, timeoutMs: number) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "user-agent": "adaptive-crawler/3.0 profiler" },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function extractSitemapUrlsFromRobots(robotsTxt: string) {
  return robotsTxt
    .split(/\r?\n/g)
    .map((l) => l.trim())
    .filter((l) => /^sitemap:/i.test(l))
    .map((l) => l.replace(/^sitemap:\s*/i, "").trim())
    .filter(Boolean);
}

function hasJsonLdInHtml(html: string) {
  return /<script[^>]+type=["']application\/ld\+json["'][^>]*>/i.test(html);
}

export async function profileDomain(opts: Partial<{
  domain: string;
  sampleUrls: string[];
  maxJsonResponses: number;
  timeoutMs: number;
}> & { domain: string; sampleUrls: string[] }): Promise<ProfilerReport> {
  const options = {
    maxJsonResponses: 30,
    timeoutMs: 45_000,
    ...opts,
    domain: opts.domain,
  };

  const robotsTxtUrl = buildUrl(options.domain, "/robots.txt");
  const robotsTxt = await tryFetchText(robotsTxtUrl, options.timeoutMs);
  const sitemapUrls = robotsTxt ? extractSitemapUrlsFromRobots(robotsTxt) : [];

  const report: ProfilerReport = {
    domain: normalizeDomain(options.domain),
    sampledUrls: options.sampleUrls,
    robotsTxtUrl: robotsTxt ? robotsTxtUrl : undefined,
    sitemapUrls,
    jsonLdDetected: false,
    candidateApis: [],
    notes: [],
  };

  if (options.sampleUrls.length === 0) {
    report.notes.push(
      "No sampleUrls provided; profiling will only fetch robots.txt and observe on about:blank.",
    );
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const candidateApis: CandidateApi[] = [];
    const seen = new Set<string>();
    let jsonCount = 0;

    page.on("response", async (res: any) => {
      try {
        const ct = res.headers()["content-type"] ?? "";
        if (jsonCount >= options.maxJsonResponses) return;
        if (!/application\/json|text\/json|\+json/i.test(ct)) return;
        const url = res.url();
        const method = res.request().method();
        const key = `${method} ${url}`;
        if (seen.has(key)) return;
        seen.add(key);
        jsonCount++;
        candidateApis.push({ url, method, contentType: ct });
      } catch {
        // ignore
      }
    });

    for (const url of options.sampleUrls.slice(0, 2)) {
      await safeGoto(page, url, options.timeoutMs);
      const html = await page.content();
      if (hasJsonLdInHtml(html)) report.jsonLdDetected = true;
    }

    for (const c of candidateApis) {
      if (report.candidateApis.find((x) => x.url === c.url && x.method === c.method)) continue;
      report.candidateApis.push(c);
    }

    return report;
  } finally {
    await browser.close();
  }
}

