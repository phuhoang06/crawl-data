# PLAN: Port Crawl4AI Ideas → TypeScript Crawler

## Overview
Nâng cấp hệ thống crawler TypeScript hiện tại bằng cách port 5 ý tưởng tốt nhất từ Crawl4AI:
1. **Rate Limiter** per domain (tránh 429)
2. **Proxy Rotation Pool** (vượt IP ban — cần thiết cho jerseyloco)
3. **Semaphore Concurrency** thực sự (thay thế InMemoryQueue đang sequential)
4. **Session Pagination** (`js_only` pattern cho Load More)
5. **Shadow DOM Flattening** (Shopify Hydrogen, Web Components)

**Test target:** `jerseyloco.com` (WooCommerce, Cloudflare, bị ban IP)

---

## Project Type: BACKEND / CLI TOOL (TypeScript/Node.js)

## Success Criteria
- [ ] Crawl 20 products từ jerseyloco.com không bị 429/403 block
- [ ] Proxy rotation tự động đổi IP khi bị rate-limit
- [ ] Concurrency chạy N requests song song thực sự (không sequential)
- [ ] Load More pagination lấy được products từ trang 2+
- [ ] Shadow DOM sites trả về HTML đầy đủ

---

## Tech Stack
| Công cụ | Mục đích | Lý do |
|---|---|---|
| `p-limit` | Semaphore concurrency | Đơn giản, battle-tested, thay InMemoryQueue |
| `playwright` | Browser (đã có) | Giữ nguyên, thêm session + shadow DOM |
| TypeScript + Zod | Schema validation (đã có) | Giữ nguyên |
| `dotenv` | Proxy config từ `.env` | Đã có, chỉ thêm biến mới |

> **Không cần thêm npm package nào ngoài `p-limit`**

---

## File Structure (Thay Đổi)

```
src/
├── util/
│   ├── rateLimiter.ts          ← NEW: Throttle per domain
│   ├── proxyPool.ts            ← NEW: Proxy rotation
│   └── logger.ts               (đã có)
├── queue/
│   ├── inMemoryQueue.ts        (đã có — giữ nguyên cho MVP)
│   └── semaphoreRunner.ts      ← NEW: p-limit based runner
├── fetcher/
│   ├── fetchWorker.ts          ← MODIFY: tích hợp proxy + rate limiter
│   └── sessionCrawler.ts       ← NEW: js_only session pagination
├── extractors/
│   ├── shadowDomExtractor.ts   ← NEW: flatten shadow DOM
│   ├── networkExtractor.ts     (đã có)
│   └── hiddenJsonExtractor.ts  (đã có)
└── cli/
    └── crawlCommand.ts         ← MODIFY: expose --proxy, --concurrency flags
```

---

## 💡 Insights Từ crawl4ai-skill/SKILL.md

> Đọc xong `complete-sdk-reference.md` (5197 dòng) — 4 phát hiện quan trọng:

| Phát Hiện | Ý Nghĩa Với Plan |
|---|---|
| `capture_network_requests=True` trong C4AI | C4AI **CÓ** XHR capture (passive, không phải intercept). TypeScript của bạn vẫn mạnh hơn vì intercept trực tiếp | 
| `enable_rate_limiting=True` có sẵn | Confirm approach Task 1.1 đúng hướng |
| `arun_many(max_concurrent=N)` | Confirm `pLimit(n)` trong Task 3.2 đúng hướng |
| Schema generation → reuse (extraction_pipeline.py) | **Đây chính xác là Case Store của bạn!** LLM → Schema → lưu → reuse không tốn token |

**Bonus Task 3.4** được thêm vào để tận dụng insight #4.

---

## Task Breakdown

### Phase 1: Rate Limiter (Foundation — Không Dependency)

- [x] **Task 1.1**: Tạo `src/util/rateLimiter.ts` ✅
  - `DomainRateLimiter` class, Map-based, `acquire(domain)` + `timeUntilReady(domain)`

- [x] **Task 1.2**: Tích hợp vào `fetchWorker.ts` ✅
  - `RATE_LIMIT_WAIT` log event trước mỗi request

---

### Phase 2: Proxy Pool (Unblock jerseyloco)

- [x] **Task 2.1**: Tạo `src/util/proxyPool.ts` ✅
  - `ProxyPool.fromEnv()` / `ProxyPool.fromString()`, Round-Robin, `markFailed()`

- [x] **Task 2.2**: Tích hợp vào `fetchWorker.ts` ✅
  - Playwright context nhận `proxy: { server }`, auto `markFailed()` khi ERR_CONNECTION
  - `PROXY_ROTATE` log event (credentials masked)

- [x] **Task 2.3**: Expose `--proxy` flag ✅
  - CLI: `--proxy "http://u:p@ip:port,..."` hoặc env `PROXY_LIST`

---

### Phase 3: Semaphore Concurrency (Thay Sequential Queue)

- [x] **Task 3.1**: Cài `p-limit` ✅ → `npm install p-limit` done

- [x] **Task 3.2**: Tạo `src/queue/semaphoreRunner.ts` ✅
  - `SemaphoreRunner({ concurrency, onProgress })`, dùng `pLimit`

- [x] **Task 3.3**: Refactor `crawlCommand.ts` ✅
  - `--concurrency N` flag, SemaphoreRunner thay InMemoryQueue pipeline
  - Legacy pipeline giữ nguyên khi `--concurrency 1`

---

### Phase 4: Session Pagination (js_only Load More)

- [x] **Task 4.1**: Tạo `src/fetcher/sessionCrawler.ts` ✅
  - `SessionCrawler` class + `discoverUrlsWithPagination()` standalone helper
  - Click "Load More" N lần trên 1 page, không reload

- [x] **Task 4.2**: Expose `--paginate` flag ✅
  - `--paginate`, `--load-more-selector`, `--product-selector`, `--max-pages`

---

### Phase 5: Shadow DOM Flattening

- [x] **Task 5.1**: Tạo `src/extractors/shadowDomExtractor.ts` ✅
  - `ShadowDomExtractor.flatten(page)` — recursive JS injection
  - `ShadowDomExtractor.hasWebComponents(html)` — auto-detect

- [x] **Task 5.2**: Tích hợp vào `fetchWorker.ts` ✅
  - Auto-detect custom elements → flatten trước khi publish HTML
  - `SHADOW_DOM_DETECTED` + `SHADOW_DOM_FLATTENED` log events

---

### 🔁 Task 3.4 (Bonus): Tích Hợp Case Store + ruleEngine Vào `semaphoreRunner`

- [ ] **Task 3.4**: Trước khi extract với LLM, check Case Store trước
  - INPUT: URL domain → lookup `caseStore[domain]` → tìm CSS rule đã học
  - OUTPUT: Nếu có rule → dùng `applyRuleConfig()` từ `ruleEngine.ts` (zero token)
  - Nếu không có rule → LLM extract → lưu CSS selectors học được vào Case Store
  - VERIFY: Crawl jerseyloco 2 lần → lần 2 không có LLM calls trong log (Case Store hit)

> 💡 **Pattern này giống hệt `extraction_pipeline.py` của Crawl4AI:** Generate schema một lần bằng LLM → dùng CSS mãi mãi. Bạn đã có nền tảng trong `fallbackWorker.ts` + `ruleEngine.ts`, chỉ cần wire chúng vào semaphoreRunner.

---

### Phase 6: Integration Test — jerseyloco.com

- [ ] **Task 6.1**: End-to-end test với tất cả 5 features bật (cần chạy thực tế)
  - Command:
    ```powershell
    npx ts-node src/cli/crawlCommand.ts `
      --domain jerseyloco.com `
      --sampleUrl https://jerseyloco.com/product-category/2026-world-cup/ `
      --limit 20 `
      --output csv `
      --concurrency 3 `
      --paginate `
      --logLevel info
    ```
  - VERIFY: CSV tồn tại, ≥ 20 rows, Price > 0, Images không rỗng, không có 429 liên tục trong log

- [ ] **Task 6.2**: TypeScript compile check
  - Command: `npx tsc --noEmit`
  - VERIFY: Zero TypeScript errors

---

## Done When
- [x] `npx tsc --noEmit` → **0 errors** ✅
- [ ] jerseyloco crawl → CSV ≥ 20 products với Price > 0 (cần chạy thực tế)
- [x] Log: `RATE_LIMIT_WAIT` events — Rate Limiter ✅
- [x] Log: `PROXY_ROTATE` events — Proxy Pool ✅
- [x] Log: `SHADOW_DOM_DETECTED/FLATTENED` — Shadow DOM ✅
- [x] `--concurrency`, `--paginate` CLI flags — Semaphore + Session ✅

---

## Notes & Risks

| Risk | Khả năng | Giải pháp |
|---|---|---|
| jerseyloco vẫn block dù có rate limit | Trung | Tăng `minDelayMs` lên 3000ms hoặc dùng proxy |
| Proxy Pool cần proxy URL thật để test | Cao | Test kiến trúc với mock proxy trước, URL thật sau |
| p-limit + nhiều Playwright pages → RAM spike | Trung | Cap `--concurrency ≤ 5`, giữ Browser Recycling |
| Shadow DOM flatten → HTML quá lớn | Thấp | Chỉ flatten khi detect custom elements, DOM prune sau |
| `js_only` selector khác nhau mỗi site | Cao | Expose qua CLI flag, không hardcode |

## Dependency Order
```
Phase 1 ──┐
Phase 2 ──┤
Phase 3 ──┼──→ Phase 6 (Integration Test)
Phase 4 ──┤
Phase 5 ──┘

[Phase 1-5 có thể chạy PARALLEL]
[Phase 6 phụ thuộc TẤT CẢ phases trên]
```

**Estimated effort:** 4-6 ngày làm việc
