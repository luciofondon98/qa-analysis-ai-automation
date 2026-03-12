import Anthropic from "@anthropic-ai/sdk";

export interface Finding {
  severity: "critical" | "warning" | "info";
  category: string;
  description: string;
}

export interface VisionAnalysisResult {
  findings: Finding[];
  summary: string;
}

export async function analyzeWithVision(
  controlBase64: string,
  variantBase64: string
): Promise<VisionAnalysisResult> {
  const client = new Anthropic();

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2048,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Eres un experto en QA visual de interfaces web. Analiza estas dos capturas de pantalla de una página web.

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

Si no hay diferencias significativas, devuelve findings vacío y un summary indicándolo.`,
          },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: controlBase64,
            },
          },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: variantBase64,
            },
          },
        ],
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";

  try {
    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return {
        findings: [],
        summary: "No se pudo parsear la respuesta del modelo de IA.",
      };
    }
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
