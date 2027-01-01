// Which browser the suites run in: Chromium, or WebKit (the engine of Safari and of every iPhone browser) with --webkit.
import { chromium, webkit } from "playwright";

const WEBKIT = process.argv.includes("--webkit");
/** Every page a suite opens says Do-Not-Track, so a --live run is not counted as players in the live game's analytics.
 *  newContext({ counted: true }) leaves it out: only for a test that never reaches the analytics server. */
export async function launch() {
  const browser = await (WEBKIT ? webkit : chromium).launch(), plain = browser.newContext.bind(browser);
  browser.newContext = async ({ counted = false, ...options } = {}) => {
    const ctx = await plain(options);
    if (!counted) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1", configurable: true }));
    return ctx;
  };
  return browser;
}
/** Collects uncaught page errors. WebKit also reports the harmless "ResizeObserver loop" notice here (the canvas follows its
 *  box one frame later); Chromium does not. Only that exact notice is skipped, and only in WebKit. */
export function watchErrors(page, errors = []) {
  page.on("pageerror", (e) => { if (!(WEBKIT && /ResizeObserver loop completed with undelivered notifications/.test(String(e)))) errors.push(String(e)); });
  return errors;
}
