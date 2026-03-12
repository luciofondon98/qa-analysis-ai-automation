# QA Automated AI — A/B Testing

Sistema de validación visual automatizada para experimentos A/B. Permite comparar el estado original de una página web contra una variante con script inyectado, usando pixel diff y análisis con IA (Claude Vision).

## Cómo funciona

1. Ingresas la **URL** de la página a testear
2. Seleccionas un **script JS** del repositorio local (carpeta `scripts/`)
3. Eliges el **dispositivo** a emular (Desktop, iPhone 14, Pixel 7)
4. El sistema ejecuta:
   - Screenshot de la página original (control)
   - Inyección del script JS seleccionado
   - Screenshot de la variante renderizada
   - Comparación pixel a pixel (pixelmatch)
   - Análisis semántico con Claude Vision API
5. Muestra los resultados: imágenes lado a lado + findings clasificados por severidad

## Stack

| Componente | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript) |
| Estilos | Tailwind CSS 4 |
| Browser Engine | Playwright (Chromium) |
| Pixel Diff | pixelmatch + pngjs |
| Vision AI | Claude Sonnet (Anthropic SDK) |

## Setup

### Requisitos

- Node.js 18+
- npm

### Instalación

```bash
# Instalar dependencias
npm install

# Instalar browsers de Playwright
npx playwright install chromium

# Configurar API key
cp .env.local.example .env.local
# Editar .env.local y agregar tu ANTHROPIC_API_KEY
```

### Variables de entorno

Crear archivo `.env.local` en la raíz:

```
ANTHROPIC_API_KEY=sk-ant-api03-...
```

### Ejecutar

```bash
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000)

## Agregar scripts de experimentos

Los scripts se guardan en la carpeta `scripts/` como archivos `.js`. La primera línea con comentario `//` se usa como descripción en la interfaz.

Ejemplo (`scripts/mi-experimento.js`):

```javascript
// Cambia el color del header a rojo
(function() {
  var header = document.querySelector('header');
  if (header) {
    header.style.backgroundColor = '#FF0000';
  }
})();
```

Los scripts se detectan automáticamente al recargar la página.

## Estructura del proyecto

```
qa-automated-ai/
├── src/app/
│   ├── page.tsx                  # Interfaz principal
│   ├── layout.tsx                # Layout
│   └── api/
│       ├── scripts/route.ts      # GET: listar scripts
│       └── run-qa/route.ts       # POST: ejecutar QA
├── lib/
│   ├── browser-manager.ts        # Playwright + dispositivos
│   ├── script-injector.ts        # Inyección de JS
│   ├── pixel-diff.ts             # Comparación pixel a pixel
│   └── vision-ai.ts              # Claude Vision API
├── scripts/                      # Scripts JS de experimentos
│   ├── example-cta-color.js
│   └── example-hide-banner.js
└── public/screenshots/           # Screenshots generados
```

## API

### `GET /api/scripts`

Retorna la lista de scripts disponibles.

```json
{
  "scripts": [
    { "name": "example-cta-color.js", "description": "Cambia el color de todos los botones CTA", "content": "..." }
  ]
}
```

### `POST /api/run-qa`

Ejecuta el pipeline de QA.

**Body:**
```json
{
  "url": "https://www.falabella.com/falabella-cl/",
  "scriptName": "example-cta-color.js",
  "device": "Desktop Chrome"
}
```

**Response:**
```json
{
  "success": true,
  "screenshots": {
    "control": "/screenshots/control-123.png",
    "variant": "/screenshots/variant-123.png",
    "diff": "/screenshots/diff-123.png"
  },
  "pixelDiff": {
    "diffPixels": 1500,
    "totalPixels": 2073600,
    "diffPercentage": 0.07
  },
  "visionAnalysis": {
    "findings": [
      { "severity": "warning", "category": "color", "description": "Botones CTA cambiaron de verde a naranja" }
    ],
    "summary": "Se detectaron cambios de color en los botones principales."
  }
}
```

## Dispositivos soportados

| Dispositivo | Viewport | Mobile |
|---|---|---|
| Desktop Chrome | 1920x1080 | No |
| iPhone 14 | 390x844 | Sí |
| Pixel 7 | 412x915 | Sí |
