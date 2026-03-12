"use client";

import { useState, useEffect, useRef } from "react";

interface Script {
  name: string;
  description: string;
  content: string;
}

interface Finding {
  severity: "critical" | "warning" | "info";
  category: string;
  description: string;
}

interface QAResult {
  success: boolean;
  timestamp: number;
  device: string;
  url: string;
  scriptName: string;
  screenshots: {
    control: string;
    variant: string;
    diff: string;
  };
  pixelDiff: {
    diffPixels: number;
    totalPixels: number;
    diffPercentage: number;
  };
  visionAnalysis: {
    findings: Finding[];
    summary: string;
  };
}

interface LogEntry {
  message: string;
  status: "running" | "done" | "error";
  time: string;
}

const DEVICES = ["Desktop Chrome", "iPhone 14", "Pixel 7"];

const SEVERITY_STYLES = {
  critical: { bg: "bg-red-900/40", border: "border-red-500", icon: "\u2715", text: "text-red-400" },
  warning: { bg: "bg-yellow-900/40", border: "border-yellow-500", icon: "\u26A0", text: "text-yellow-400" },
  info: { bg: "bg-blue-900/40", border: "border-blue-500", icon: "\u2139", text: "text-blue-400" },
};

const LOG_STATUS_ICON = {
  running: "\u25CB",
  done: "\u2713",
  error: "\u2715",
};

const LOG_STATUS_COLOR = {
  running: "text-yellow-400",
  done: "text-green-400",
  error: "text-red-400",
};

export default function Home() {
  const [url, setUrl] = useState("");
  const [scripts, setScripts] = useState<Script[]>([]);
  const [selectedScript, setSelectedScript] = useState("");
  const [device, setDevice] = useState("Desktop Chrome");
  const [aiModel, setAiModel] = useState("groq");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QAResult | null>(null);
  const [error, setError] = useState("");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<"results" | "process">("process");
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/scripts")
      .then((res) => res.json())
      .then((data) => {
        setScripts(data.scripts || []);
        if (data.scripts?.length > 0) {
          setSelectedScript(data.scripts[0].name);
        }
      })
      .catch(() => setError("Error cargando scripts"));
  }, []);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const runQA = async () => {
    if (!url || !selectedScript) return;

    setLoading(true);
    setError("");
    setResult(null);
    setLogs([]);
    setActiveTab("process");

    try {
      const res = await fetch("/api/run-qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, scriptName: selectedScript, device, aiModel }),
      });

      const reader = res.body?.getReader();
      if (!reader) {
        setError("No se pudo iniciar el stream");
        setLoading(false);
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));

            if (data.type === "log") {
              setLogs((prev) => [...prev, { message: data.message, status: data.status, time: data.time }]);
            } else if (data.type === "result") {
              setResult(data as QAResult);
              setActiveTab("results");
            } else if (data.type === "error") {
              setError(data.error);
            }
          } catch {
            // skip malformed events
          }
        }
      }
    } catch {
      setError("Error de conexion con el servidor");
    } finally {
      setLoading(false);
    }
  };

  const criticalCount = result?.visionAnalysis.findings.filter((f) => f.severity === "critical").length || 0;
  const warningCount = result?.visionAnalysis.findings.filter((f) => f.severity === "warning").length || 0;
  const infoCount = result?.visionAnalysis.findings.filter((f) => f.severity === "info").length || 0;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">QA Automated AI</h1>
        <p className="text-gray-400">Validacion visual automatizada de experimentos A/B con IA</p>
      </div>

      {/* Controls */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">URL de la pagina</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.falabella.com/falabella-cl/"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Script del experimento</label>
            <select
              value={selectedScript}
              onChange={(e) => setSelectedScript(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              {scripts.length === 0 && <option value="">No hay scripts disponibles</option>}
              {scripts.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} — {s.description}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-end gap-4 flex-wrap">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Dispositivo</label>
            <select
              value={device}
              onChange={(e) => setDevice(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              {DEVICES.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Modelo de IA</label>
            <select
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              <option value="groq">Groq - Llama 4 Scout (Gratis)</option>
              <option value="gemini">Gemini 2.0 Flash (Gratis)</option>
              <option value="claude">Claude Sonnet (Anthropic)</option>
            </select>
          </div>

          <button
            onClick={runQA}
            disabled={loading || !url || !selectedScript}
            className="bg-green-600 hover:bg-green-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold px-8 py-2.5 rounded-lg transition-colors flex items-center gap-2"
          >
            {loading ? (
              <>
                <span className="animate-spin">&#9696;</span>
                Ejecutando...
              </>
            ) : (
              <>Ejecutar QA</>
            )}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-900/30 border border-red-700 rounded-xl p-4 mb-8">
          <p className="text-red-400 font-medium">{error}</p>
        </div>
      )}

      {/* Tabs */}
      {(logs.length > 0 || result) && (
        <>
          <div className="flex border-b border-gray-800 mb-6">
            <button
              onClick={() => setActiveTab("process")}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "process"
                  ? "border-green-500 text-green-400"
                  : "border-transparent text-gray-500 hover:text-gray-300"
              }`}
            >
              Proceso
              {loading && <span className="ml-2 animate-pulse">&#9679;</span>}
            </button>
            <button
              onClick={() => setActiveTab("results")}
              disabled={!result}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "results"
                  ? "border-green-500 text-green-400"
                  : !result
                  ? "border-transparent text-gray-700 cursor-not-allowed"
                  : "border-transparent text-gray-500 hover:text-gray-300"
              }`}
            >
              Resultados
              {result && (
                <span className="ml-2 text-xs">
                  {criticalCount > 0 && <span className="text-red-400">{criticalCount}C </span>}
                  {warningCount > 0 && <span className="text-yellow-400">{warningCount}W </span>}
                  {infoCount > 0 && <span className="text-blue-400">{infoCount}I</span>}
                </span>
              )}
            </button>
          </div>

          {/* Process Tab */}
          {activeTab === "process" && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
              <div className="bg-gray-800 px-4 py-2.5 text-sm font-medium text-gray-300 flex items-center gap-2">
                <span className="font-mono text-xs text-gray-500">$</span>
                Logs del proceso
              </div>
              <div className="p-4 font-mono text-sm max-h-96 overflow-y-auto">
                {logs.map((log, i) => (
                  <div key={i} className="flex items-start gap-3 py-1.5">
                    <span className="text-gray-600 text-xs min-w-[70px]">
                      {new Date(log.time).toLocaleTimeString()}
                    </span>
                    <span className={`${LOG_STATUS_COLOR[log.status]} min-w-[16px]`}>
                      {LOG_STATUS_ICON[log.status]}
                    </span>
                    <span className={log.status === "error" ? "text-red-400" : "text-gray-300"}>
                      {log.message}
                    </span>
                  </div>
                ))}
                {loading && (
                  <div className="flex items-start gap-3 py-1.5">
                    <span className="text-gray-600 text-xs min-w-[70px]">&nbsp;</span>
                    <span className="text-yellow-400 animate-pulse min-w-[16px]">&#9679;</span>
                    <span className="text-gray-500">Esperando...</span>
                  </div>
                )}
                <div ref={logsEndRef} />
              </div>
            </div>
          )}

          {/* Results Tab */}
          {activeTab === "results" && result && (
            <div className="space-y-6">
              {/* Summary Bar */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-gray-400 text-sm">Pixel Diff: </span>
                  <span
                    className={`font-bold ${
                      result.pixelDiff.diffPercentage > 5
                        ? "text-red-400"
                        : result.pixelDiff.diffPercentage > 1
                        ? "text-yellow-400"
                        : "text-green-400"
                    }`}
                  >
                    {result.pixelDiff.diffPercentage}%
                  </span>
                  <span className="text-gray-600 text-sm ml-2">
                    ({result.pixelDiff.diffPixels.toLocaleString()} px de{" "}
                    {result.pixelDiff.totalPixels.toLocaleString()})
                  </span>
                </div>
                <div className="flex gap-3 text-sm">
                  {criticalCount > 0 && <span className="text-red-400 font-medium">{criticalCount} critical</span>}
                  {warningCount > 0 && <span className="text-yellow-400 font-medium">{warningCount} warning</span>}
                  {infoCount > 0 && <span className="text-blue-400 font-medium">{infoCount} info</span>}
                </div>
              </div>

              {/* Screenshots */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                  <div className="bg-gray-800 px-4 py-2 text-sm font-medium text-gray-300">Control (Original)</div>
                  <div className="p-2">
                    <img src={result.screenshots.control} alt="Control" className="w-full rounded border border-gray-700" />
                  </div>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                  <div className="bg-gray-800 px-4 py-2 text-sm font-medium text-gray-300">Variante (Con Script)</div>
                  <div className="p-2">
                    <img src={result.screenshots.variant} alt="Variant" className="w-full rounded border border-gray-700" />
                  </div>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                  <div className="bg-gray-800 px-4 py-2 text-sm font-medium text-gray-300">Diff Visual</div>
                  <div className="p-2">
                    <img src={result.screenshots.diff} alt="Diff" className="w-full rounded border border-gray-700" />
                  </div>
                </div>
              </div>

              {/* AI Analysis */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                <div className="bg-gray-800 px-4 py-3 text-sm font-medium text-gray-300">
                  Analisis IA — {aiModel === "groq" ? "Groq (Llama 4 Scout)" : aiModel === "gemini" ? "Gemini 2.0 Flash" : "Claude Sonnet"}
                </div>
                <div className="p-4">
                  <p className="text-gray-300 mb-4">{result.visionAnalysis.summary}</p>
                  {result.visionAnalysis.findings.length > 0 ? (
                    <div className="space-y-2">
                      {result.visionAnalysis.findings.map((f, i) => {
                        const style = SEVERITY_STYLES[f.severity];
                        return (
                          <div
                            key={i}
                            className={`${style.bg} border ${style.border} rounded-lg px-4 py-3 flex items-start gap-3`}
                          >
                            <span className={`${style.text} font-bold text-lg leading-none mt-0.5`}>{style.icon}</span>
                            <div>
                              <span className={`${style.text} text-xs font-semibold uppercase`}>
                                {f.severity} — {f.category}
                              </span>
                              <p className="text-gray-200 text-sm mt-0.5">{f.description}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-green-400">No se encontraron discrepancias significativas.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
