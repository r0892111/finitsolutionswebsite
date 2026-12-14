/**
 * Het contactnummer van ManyChat uit de link in de Instagram-DM (`?mc=123456`), sinds 14/12.
 *
 * Dat nummer wijst één persoon aan. Daarom:
 * - het gaat ENKEL mee met een aanvraag die de bezoeker zelf verstuurt (components/hub/stap-formulier.tsx),
 *   zodat Tuesday de aanvraag aan de juiste DM-lead kan hangen;
 * - het gaat NIET mee met de anonieme tellers (bezoek, video, formulierpad, promptpagina), en niet
 *   naar Google of Meta: het script in app/p/layout.tsx haalt `mc` uit de adresbalk vóór er iets
 *   anders laadt en bewaart het hier, in sessionStorage (weg zodra het tabblad sluit).
 *
 * Gedrag per persoon volgen (wie opende, wie kopieerde) staat UIT. Het kan aan met
 * NEXT_PUBLIC_PROMPT_MC_GEDRAG=1 (browser) samen met PROMPT_MC_GEDRAG=1 (functie prompt-bezoek),
 * maar pas na Alex' ja, een aangepaste privacyverklaring en een zin in de DM: zie lib/prompt-meting.ts.
 */

export const MC_OPSLAG = "finit_dm_contact";
/** Een contactnummer van ManyChat: alleen cijfers. */
const MC_VORM = /^\d{4,24}$/;

/** Het nummer in zijn enige geldige vorm (alleen cijfers), anders "". Ook voor de server. */
export function mcNetjes(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : typeof v === "number" && Number.isSafeInteger(v) ? String(v) : "";
  return MC_VORM.test(s) ? s : "";
}

/**
 * Het script dat in de <head> van /p/… staat: verhuist `mc` van de adresbalk naar sessionStorage,
 * vóór de rest van de pagina laadt. Zo ziet geen enkel meetprogramma het nummer in de link.
 * Gewone tekst (geen import): het loopt vóór React.
 */
export const MC_UIT_ADRESBALK = `(function(){try{var u=new URL(location.href);var m=u.searchParams.get("mc");if(m===null)return;u.searchParams.delete("mc");history.replaceState(history.state,"",u.pathname+u.search+u.hash);if(/^\\d{4,24}$/.test(m))sessionStorage.setItem(${JSON.stringify(MC_OPSLAG)},m)}catch(e){}})();`;

/** Het contactnummer van dit bezoek, of "". Alleen in de browser. */
export function leesMc(): string {
  try {
    // Vangnet als het script in de <head> niet liep: dan staat `mc` nog in de link.
    const uitLink = mcNetjes(new URLSearchParams(window.location.search).get("mc"));
    if (uitLink) {
      window.sessionStorage.setItem(MC_OPSLAG, uitLink);
      return uitLink;
    }
    return mcNetjes(window.sessionStorage.getItem(MC_OPSLAG));
  } catch {
    return "";
  }
}
