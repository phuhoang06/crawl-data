import { GoogleGenerativeAI } from "@google/generative-ai";
import { ProductSchema, type Product } from "../domain/productSchema";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY (or GOOGLE_API_KEY) env var");
  }
  return new GoogleGenerativeAI(apiKey);
}

const SYSTEM = [
  "Bạn là AI trích xuất dữ liệu sản phẩm e-commerce.",
  "Nhiệm vụ: đọc HTML đã được cắt gọn và trả về JSON đúng schema, KHÔNG bịa.",
  "Nếu thiếu thông tin bắt buộc, hãy trả về JSON với trường thiếu là null/[] và thêm field _errors (mảng string) mô tả thiếu gì.",
].join("\n");

export async function extractProductWithLlm(opts: {
  html: string;
  url: string;
  schemaHint?: string;
  promptTemplate?: string;
}): Promise<{ product: Product | null; rawJson: any }> {
  const genAI = getGeminiClient();
  const model = genAI.getGenerativeModel({
    model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
    },
  });

  const schema = opts.schemaHint
    ? opts.schemaHint
    : JSON.stringify(
        {
          url: "string(url)",
          title: "string(min 5)",
          price: "int(>0)",
          images: ["string(url)"],
          variants: [
            { sku: "string", price: "int(>0)", options: { anyKey: "string" } },
          ],
        },
        null,
        2,
      );

  const userPrompt = opts.promptTemplate
    ? opts.promptTemplate
    : [
        "Hãy trích xuất dữ liệu sản phẩm từ HTML dưới đây theo schema JSON.",
        "Chỉ trả về JSON, không markdown, không giải thích.",
      ].join("\n");

  const input = [
    userPrompt,
    "",
    "URL:",
    opts.url,
    "",
    "SCHEMA:",
    schema,
    "",
    "HTML:",
    opts.html,
  ].join("\n");

  const resp = await model.generateContent(SYSTEM + "\n\n" + input);

  const text = resp.response.text();
  console.log(`[LLM_DEBUG] RAW_TEXT: ${text.substring(0, 500)}...`);
  let raw: any = null;
  try {
    raw = JSON.parse(text);
  } catch {
    console.error(`[LLM_DEBUG] JSON_PARSE_FAILED: ${text}`);
    raw = null;
  }

  try {
    const parsed = ProductSchema.parse(raw);
    console.log(`[LLM_DEBUG] PARSE_SUCCESS: ${parsed.title}`);
    return { product: parsed, rawJson: raw };
  } catch (e: any) {
    console.error(`[LLM_DEBUG] SCHEMA_VALIDATION_FAILED: ${e.message}`);
    return { product: null, rawJson: raw };
  }
}

