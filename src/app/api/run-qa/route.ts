import { NextRequest } from "next/server";
import fs from "fs";
import path from "path";
import { createPage, navigateAndScreenshot } from "@/lib/browser-manager";
import { injectScript } from "@/lib/script-injector";
import { compareScreenshots } from "@/lib/pixel-diff";
import { analyzeWithVision } from "@/lib/vision-ai";
import { analyzeWithGemini } from "@/lib/vision-gemini";
import { analyzeWithGroq } from "@/lib/vision-groq";

const SCRIPTS_DIR = path.join(process.cwd(), "scripts");
const SCREENSHOTS_DIR = path.join(process.cwd(), "public", "screenshots");

export async function POST(request: NextRequest) {
  const { url, scriptName, device, aiModel } = await request.json();

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function sendLog(message: string, status: "running" | "done" | "error" = "running") {
        const data = JSON.stringify({ type: "log", message, status, time: new Date().toISOString() });
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      }

      function sendResult(result: Record<string, unknown>) {
        const data = JSON.stringify({ type: "result", ...result });
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      }

      function sendError(error: string) {
        const data = JSON.stringify({ type: "error", error });
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      }

      if (!url || !scriptName) {
        sendError("url and scriptName are required");
        controller.close();
        return;
      }

      const scriptPath = path.join(SCRIPTS_DIR, scriptName);
      if (!fs.existsSync(scriptPath)) {
        sendError(`Script not found: ${scriptName}`);
        controller.close();
        return;
      }

      const scriptContent = fs.readFileSync(scriptPath, "utf-8");
      const deviceName = device || "Desktop Chrome";
      const timestamp = Date.now();

      if (!fs.existsSync(SCREENSHOTS_DIR)) {
        fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
      }

      let context;
      try {
        // Step 1
        sendLog(`Abriendo navegador (${deviceName})...`);
        const { context: ctx1, page: controlPage } = await createPage(deviceName);

        sendLog(`Navegando a ${url}...`);
        const controlBuffer = await navigateAndScreenshot(controlPage, url);
        sendLog("Screenshot del control capturado", "done");
        await ctx1.close();

        // Step 2
        sendLog("Abriendo segunda instancia para variante...");
        const { context: ctx2, page: variantPage } = await createPage(deviceName);
        context = ctx2;

        sendLog("Navegando a URL para variante...");
        await variantPage.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
        await variantPage.waitForTimeout(5000);

        sendLog(`Inyectando script: ${scriptName}...`);
        await injectScript(variantPage, scriptContent);
        sendLog("Script inyectado correctamente", "done");

        sendLog("Capturando screenshot de variante...");
        const variantBuffer = await variantPage.screenshot({ fullPage: true });
        sendLog("Screenshot de variante capturado", "done");
        await ctx2.close();
        context = null;

        // Step 3
        sendLog("Guardando screenshots...");
        const controlFile = `control-${timestamp}.png`;
        const variantFile = `variant-${timestamp}.png`;
        const diffFile = `diff-${timestamp}.png`;

        fs.writeFileSync(path.join(SCREENSHOTS_DIR, controlFile), controlBuffer);
        fs.writeFileSync(path.join(SCREENSHOTS_DIR, variantFile), variantBuffer);
        sendLog("Screenshots guardados", "done");

        // Step 4
        sendLog("Ejecutando comparacion pixel a pixel (pixelmatch)...");
        const pixelDiff = await compareScreenshots(controlBuffer, Buffer.from(variantBuffer));
        const diffImageBuffer = Buffer.from(pixelDiff.diffImageBase64, "base64");
        fs.writeFileSync(path.join(SCREENSHOTS_DIR, diffFile), diffImageBuffer);
        sendLog(`Pixel diff completado: ${Math.round(pixelDiff.diffPercentage * 100) / 100}% diferencia`, "done");

        // Step 5
        const controlBase64 = controlBuffer.toString("base64");
        const variantBase64 = Buffer.from(variantBuffer).toString("base64");
        const selectedModel = aiModel || "groq";
        const modelLabels: Record<string, string> = {
          groq: "Groq (Llama 4 Scout)",
          gemini: "Gemini 2.0 Flash",
          claude: "Claude Sonnet",
        };
        const modelLabel = modelLabels[selectedModel] || selectedModel;

        sendLog(`Enviando imagenes a ${modelLabel} para analisis visual...`);
        let visionAnalysis;
        try {
          if (selectedModel === "claude") {
            visionAnalysis = await analyzeWithVision(controlBase64, variantBase64);
          } else if (selectedModel === "gemini") {
            visionAnalysis = await analyzeWithGemini(controlBase64, variantBase64);
          } else {
            visionAnalysis = await analyzeWithGroq(controlBase64, variantBase64);
          }
          const findingsCount = visionAnalysis.findings.length;
          sendLog(`Analisis IA completado: ${findingsCount} hallazgo(s) encontrado(s)`, "done");
        } catch (aiError) {
          const keyHints: Record<string, string> = {
            claude: "ANTHROPIC_API_KEY",
            gemini: "GEMINI_API_KEY",
            groq: "GROQ_API_KEY",
          };
          const keyHint = keyHints[selectedModel] || "API_KEY";
          sendLog(`Error en analisis IA: ${aiError}`, "error");
          visionAnalysis = {
            findings: [
              {
                severity: "warning" as const,
                category: "other",
                description: `Vision AI analysis failed: ${aiError}. Check your ${keyHint} in .env.local`,
              },
            ],
            summary: "Vision AI analysis could not be completed. Pixel diff results are still available.",
          };
        }

        sendLog("Proceso completado exitosamente", "done");

        sendResult({
          success: true,
          timestamp,
          device: deviceName,
          url,
          scriptName,
          screenshots: {
            control: `/screenshots/${controlFile}`,
            variant: `/screenshots/${variantFile}`,
            diff: `/screenshots/${diffFile}`,
          },
          pixelDiff: {
            diffPixels: pixelDiff.diffPixels,
            totalPixels: pixelDiff.totalPixels,
            diffPercentage: Math.round(pixelDiff.diffPercentage * 100) / 100,
          },
          visionAnalysis,
        });
      } catch (error) {
        if (context) await context.close();
        sendLog(`Error: ${error}`, "error");
        sendError(`QA execution failed: ${error}`);
      }

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
