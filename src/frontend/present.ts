/** Presentation mode (`?present=1`): hides the demo labels for recorded product videos only.
 *  The default app always labels demo data. Narration and written docs still disclose that the data is fictional. */
export const PRESENT: boolean = (() => { try { return typeof location !== "undefined" && new URLSearchParams(location.search).has("present"); } catch { return false; } })();
