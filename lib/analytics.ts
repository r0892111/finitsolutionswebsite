/**
 * Shared analytics helper — single source of truth for all dataLayer events.
 * Every component should import `pushEvent` from here instead of defining its own.
 *
 * Since 7 Dec 2026 (Alex: "hoe meer we weten hoe beter"): the GTM container only forwards
 * form_submitted, vsl_voortgang and hub_toegang to Google Analytics, so the form steps, the
 * button clicks and the rest never arrived. The events in NAAR_GA4 now also go straight to
 * Google Analytics with gtag. `window.gtag` only exists after consent for statistics or
 * marketing (lib/consent.ts), and Consent Mode still decides what Google may store, so
 * without consent nothing extra is sent. Events GTM already forwards are NOT in the list
 * (they would count twice).
 */
const GA4_ID = "G-58Y7QETP6R";

/** Custom events that go straight to Google Analytics (GTM has no tag for them). */
const NAAR_GA4 = new Set([
  "hub_view",
  "hub_form_stap",
  "hub_menu",
  "hub_klik",
  "cursus_view",
  "cursus_form_stap",
  "cursus_menu",
  "form_open",
  "form_submit",
  "cta_click",
  "contact_click",
  "vsl_start",
  "calculator_interaction",
  "prompt_view",
  "prompt_kopieer",
  "prompt_pdf",
  "prompt_cta",
]);

/**
 * The name in Google Analytics. A form step carries its number in the name (hub_form_stap_2):
 * an event name shows in every GA4 report at once, a parameter only after someone registers
 * it as a custom dimension.
 */
function ga4Naam(event: string, params?: Record<string, string>): string {
  const stap = params?.stap;
  return (event === "hub_form_stap" || event === "cursus_form_stap") && stap && /^\d{1,2}$/.test(stap) ? `${event}_${stap}` : event;
}

export function pushEvent(
  event: string,
  params?: Record<string, string>
) {
  if (typeof window !== "undefined") {
    (window as any).dataLayer = (window as any).dataLayer || [];
    (window as any).dataLayer.push({ event, ...params });
    try {
      const gtag = (window as any).gtag;
      if (NAAR_GA4.has(event) && typeof gtag === "function") gtag("event", ga4Naam(event, params), { ...params, send_to: GA4_ID });
    } catch {
      /* measuring must never break anything */
    }
  }
}
