// Which browser the suites run in: Chromium, or WebKit (the engine of Safari and of every iPhone browser) with --webkit.
import { chromium, webkit } from "playwright";

const WEBKIT = process.argv.includes("--webkit");
export const launch = () => (WEBKIT ? webkit : chromium).launch();
/** Collects uncaught page errors. WebKit also reports the harmless "ResizeObserver loop" notice here (the canvas follows its
 *  box one frame later); Chromium does not. Only that exact notice is skipped, and only in WebKit. */
export function watchErrors(page, errors = []) {
  page.on("pageerror", (e) => { if (!(WEBKIT && /ResizeObserver loop completed with undelivered notifications/.test(String(e)))) errors.push(String(e)); });
  return errors;
}
