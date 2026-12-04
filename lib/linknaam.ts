/**
 * Adnaam of campagnenaam uit de link van een advertentie (utm_content, utm_campaign), opgekuist:
 * eerst ontcijferen (Meta codeert een "/" soms dubbel: %252F), dan enkel letters, cijfers, - _ . /
 * en spaties, max. 80 tekens. Gebruikt door hub-bezoek en vsl-meting.
 */
export function linkNaam(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let s = v;
  for (let i = 0; i < 3 && /%[0-9A-Fa-f]{2}/.test(s); i++) {
    try {
      s = decodeURIComponent(s);
    } catch {
      break;
    }
  }
  const schoon = s.replace(/[^A-Za-z0-9_. /-]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return schoon || null;
}
