// ============================================================
// Gemini AI Client + Embedding Utilities
// ============================================================

import { GoogleGenerativeAI, type GenerativeModel } from '@google/generative-ai';

const apiKey = process.env.GEMINI_API_KEY || 'BUILD_PLACEHOLDER';
const genAI = new GoogleGenerativeAI(apiKey);

function checkApiKey() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY environment variable is required at runtime');
  }
}


// Flash model for fast, cost-efficient tasks (matching, extraction)
export const flashModel: GenerativeModel = genAI.getGenerativeModel({
  model: 'gemini-1.5-flash',
  generationConfig: {
    temperature: 0.2,  // Low temp for consistent scoring
    maxOutputTokens: 2048,
  },
});

// Pro model for high-quality generation (resume tailoring, cover letters)
export const proModel: GenerativeModel = genAI.getGenerativeModel({
  model: 'gemini-1.5-pro',
  generationConfig: {
    temperature: 0.7,
    maxOutputTokens: 4096,
  },
});

// Embedding model
const embeddingModel = genAI.getGenerativeModel({
  model: 'text-embedding-004',
});

/**
 * Generate a 768-dimensional embedding for text
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  checkApiKey();
  const truncated = text.slice(0, 8000); // Stay within token limits
  const result = await embeddingModel.embedContent(truncated);
  return result.embedding.values;
}

/**
 * Generate a JSON response from Gemini Flash (with retry on parse failure)
 */
export async function generateJSON<T>(
  prompt: string,
  retries = 2
): Promise<T> {
  checkApiKey();
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await flashModel.generateContent(prompt);
      const text = result.response.text().trim();
      
      // Strip markdown code fences if present
      const jsonText = text.replace(/^```json?\n?/, '').replace(/\n?```$/, '');
      return JSON.parse(jsonText) as T;
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(1000 * (attempt + 1));
    }
  }
  throw new Error('Failed to generate JSON after retries');
}

/**
 * Generate free-form text (for resume tailoring, cover letters)
 */
export async function generateText(
  prompt: string,
  useProModel = false
): Promise<string> {
  checkApiKey();
  const model = useProModel ? proModel : flashModel;
  const result = await model.generateContent(prompt);
  return result.response.text().trim();
}


/**
 * Interpolate template variables
 */
export function interpolate(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`);
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
