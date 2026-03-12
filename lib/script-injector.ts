import type { Page } from "playwright";

export async function injectScript(page: Page, scriptContent: string): Promise<void> {
  await page.evaluate((script) => {
    const fn = new Function(script);
    fn();
  }, scriptContent);
  // Wait for DOM changes to render
  await page.waitForTimeout(2000);
}
