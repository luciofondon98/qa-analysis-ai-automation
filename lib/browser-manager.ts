import { chromium, type Browser, type Page, type BrowserContext } from "playwright";

export interface DeviceConfig {
  name: string;
  viewport: { width: number; height: number };
  userAgent: string;
  isMobile: boolean;
}

export const DEVICES: Record<string, DeviceConfig> = {
  "Desktop Chrome": {
    name: "Desktop Chrome",
    viewport: { width: 1920, height: 1080 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    isMobile: false,
  },
  "iPhone 14": {
    name: "iPhone 14",
    viewport: { width: 390, height: 844 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    isMobile: true,
  },
  "Pixel 7": {
    name: "Pixel 7",
    viewport: { width: 412, height: 915 },
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
    isMobile: true,
  },
};

let browserInstance: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browserInstance || !browserInstance.isConnected()) {
    browserInstance = await chromium.launch({ headless: true });
  }
  return browserInstance;
}

export async function createPage(deviceName: string): Promise<{ context: BrowserContext; page: Page }> {
  const browser = await getBrowser();
  const device = DEVICES[deviceName] || DEVICES["Desktop Chrome"];

  const context = await browser.newContext({
    viewport: device.viewport,
    userAgent: device.userAgent,
    isMobile: device.isMobile,
  });

  const page = await context.newPage();
  return { context, page };
}

export async function navigateAndScreenshot(
  page: Page,
  url: string
): Promise<Buffer> {
  // Use domcontentloaded + manual wait instead of networkidle
  // Heavy sites (e-commerce, airlines) never reach networkidle due to analytics/ads
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  // Wait for visual content to render
  await page.waitForTimeout(5000);
  const screenshot = await page.screenshot({ fullPage: true });
  return Buffer.from(screenshot);
}

export async function closeBrowser(): Promise<void> {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}
