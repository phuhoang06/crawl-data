# Adaptive Scout & Clone Crawler

## Goal
Build a universal e-commerce crawler that auto-detects platform, learns DOM structure via AI (Gemini Flash), and exports BurgerShop CSV format.

## Tasks
- [x] Task 1: Setup project (package.json, .env, folder structure) → Verify: `npm install` runs clean ✅
- [x] Task 2: Core engine — Platform Detector + Product URL Collector → Verify: Detects all 4 test sites correctly ✅
- [x] Task 3: Data Extractors (Shopify API, ld+json, OG meta, embedded JSON) → Verify: gearcarcover.com returns full product data ✅
- [x] Task 4: Adaptive Scout — DOM Fingerprint + Gemini Vision + DATA MAP → Verify: steeltowntees.com generates working DATA MAP ✅
- [x] Task 5: Clone Module — Batch extract with DATA MAP + P0 validation → Verify: Extracts 10+ products from collection ✅
- [x] Task 6: CSV Writer (BurgerShop 52-column format) → Verify: Output matches temple.csv header ✅
- [x] Task 7: CLI interface + Stealth browser config → Verify: `node index.js --url <URL>` works end-to-end ✅
- [ ] Task 8: Test on all 4 sites → Verify: CSV output 80%+ data coverage (2/4 done)

## Done When
- [ ] `node index.js --url https://gearcarcover.com/collections/car-seat-covers` outputs valid CSV
- [ ] `node index.js --url https://steeltowntees.com/category/trending-collection` outputs valid CSV
- [ ] CSV matches temple.csv header format (52 columns)
