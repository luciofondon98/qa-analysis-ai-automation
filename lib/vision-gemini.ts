import { GoogleGenerativeAI } from "@google/generative-ai";
import type { VisionAnalysisResult } from "./vision-ai.js";

export async function analyzeWithGemini(
  controlBase64: string,
  variantBase64: string
): Promise<VisionAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY not set in .env.local");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

  const prompt = `Eres un experto en QA visual de interfaces web. Analiza estas dos capturas de pantalla de una página web.

La PRIMERA imagen es la página ORIGINAL (control, sin modificaciones).
La SEGUNDA imagen es la página con CAMBIOS aplicados (variante del experimento A/B).

Identifica TODAS las diferencias visuales entre ambas y clasifícalas. Responde ÚNICAMENTE con un JSON válido con esta estructura:
{
  "findings": [
    {
      "severity": "critical" | "warning" | "info",
      "category": "layout" | "text" | "color" | "image" | "element_missing" | "element_added" | "responsive" | "other",
      "description": "Descripción clara de la diferencia encontrada"
    }
  ],
  "summary": "Resumen general de los cambios detectados en 1-2 oraciones"
}

Criterios de severidad:
- critical: Elementos rotos, texto ilegible, layout completamente roto, elementos superpuestos
- warning: Cambios significativos de diseño, diferencias de color notables, elementos desalineados
- info: Cambios menores, diferencias sutiles esperables del experimento

Si no hay diferencias significativas, devuelve findings vacío y un summary indicándolo.`;

  // Retry logic for rate limiting (429)
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await model.generateContent([
        prompt,
        {
          inlineData: {
            mimeType: "image/png",
            data: controlBase64,
          },
        },
        {
          inlineData: {
            mimeType: "image/png",
            data: variantBase64,
          },
        },
      ]);

      const text = result.response.text();
      return parseVisionResponse(text);
    } catch (err) {
      lastError = err;
      const errMsg = String(err);
      if (errMsg.includes("429") && attempt < 2) {
        // Wait before retrying: 15s, then 30s
        await new Promise((r) => setTimeout(r, (attempt + 1) * 15000));
        continue;
      }
      throw err;
    }
  }
  throw lastError;

}

function parseVisionResponse(text: string): VisionAnalysisResult {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      findings: [],
      summary: "No se pudo parsear la respuesta del modelo de IA.",
    };
  }
  try {
    return JSON.parse(jsonMatch[0]) as VisionAnalysisResult;
  } catch {
    return {
      findings: [
        {
          severity: "warning",
          category: "other",
          description: "La respuesta del modelo no pudo ser parseada como JSON.",
        },
      ],
      summary: text.slice(0, 500),
    };
  }
}
