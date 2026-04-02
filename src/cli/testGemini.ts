import { GoogleGenerativeAI } from "@google/generative-ai";

async function testGemini() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Missing GEMINI_API_KEY");
    process.exit(1);
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  console.log("Listing models...");
  try {
    // Note: listModels is on the genAI object, not a model instance
    const models = await (genAI as any).getGenerativeModel({ model: "gemini-1.5-flash" }).listModels();
    console.log("Available models:", models);
  } catch (e: any) {
    // If listModels is not accessible this way, try a fallback model
    console.log("Failed to list models, trying 'gemini-1.5-flash' again with full name...");
    const model = genAI.getGenerativeModel({ model: "models/gemini-1.5-flash" });
    try {
        const result = await model.generateContent("Say hello!");
        console.log("Success with 'models/gemini-1.5-flash':", result.response.text());
    } catch (e2: any) {
        console.error("Error with 'models/gemini-1.5-flash':", e2.message);
        
        console.log("Trying 'gemini-pro'...");
        const modelPro = genAI.getGenerativeModel({ model: "gemini-pro" });
        try {
            const resPro = await modelPro.generateContent("Say hello!");
            console.log("Success with 'gemini-pro':", resPro.response.text());
        } catch (e3: any) {
            console.error("Error with 'gemini-pro':", e3.message);
        }
    }
  }
}

testGemini();
