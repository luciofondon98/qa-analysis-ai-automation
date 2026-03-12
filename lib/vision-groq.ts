import Groq from "groq-sdk";
import type { VisionAnalysisResult } from "./vision-ai.js";

export async function analyzeWithGroq(
  controlBase64: string,
  variantBase64: string
): Promise<VisionAnalysisResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY not set in .env.local");
  }

  const client = new Groq({ apiKey });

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

  const response = await client.chat.completions.create({
    model: "meta-llama/llama-4-scout-17b-16e-instruct",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: { url: `data:image/png;base64,${controlBase64}` },
          },
          {
            type: "image_url",
            image_url: { url: `data:image/png;base64,${variantBase64}` },
          },
        ],
      },
    ],
    max_tokens: 2048,
  });

  const text = response.choices[0]?.message?.content || "";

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
