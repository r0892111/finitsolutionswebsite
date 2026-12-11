/**
 * Controles op contactgegevens, dezelfde in de browser (hubformulier) en op de
 * server (netlify/functions/contact-submit.ts).
 */

import { parsePhoneNumberFromString } from "libphonenumber-js/max";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Een telefoonnummer zoals we het bewaren, of "" als het niet klopt (Alex, 10/12: iemand vulde 0000000 in).
 * Dezelfde controle in de browser en op de server, op elk formulier.
 *
 *  - Zonder landcode is het een Belgisch nummer: "0470 12 34 56", "03 123 45 67". Met "+" of "00" ervoor
 *    mag elk land. Of het nummer bestaat in dat land (lengte, begincijfers) zegt libphonenumber-js.
 *  - Geweigerd: letters, te kort of te lang, hetzelfde cijfer herhaald (0000000, 0470 00 00 00) en een
 *    nummer dat gewoon optelt of aftelt (012 34 56 78).
 *  - De schrijfwijze is die van Tuesday en de PAPI-automaat (Luka, 25/11): landcode apart, cijfers gesplitst.
 *    Gsm "+32 470 12 34 56", vast "+32 3 123 45 67" of "+32 16 12 34 56"; een ander land op zijn eigen manier.
 */
export function telefoonNetjes(s: string): string {
  const t = s.trim();
  if (t.length > 40 || !/^\+?[\d\s().\/-]+$/.test(t)) return "";
  try {
    const nr = parsePhoneNumberFromString(t, "BE");
    if (!nr || !nr.isValid()) return "";
    const cijfers = nr.nationalNumber;
    if (/(\d)\1{5,}$/.test(cijfers) || new Set(cijfers).size < 3) return "";
    if (isReeks(cijfers) || isReeks(`0${cijfers}`)) return "";
    return nr.formatInternational();
  } catch {
    return "";
  }
}

/** Telt elk cijfer één op (of één af) tegenover het vorige, van het eerste tot het laatste? "12345678", "98765432". */
function isReeks(cijfers: string): boolean {
  let op = true;
  let af = true;
  for (let i = 1; i < cijfers.length; i++) {
    const verschil = cijfers.charCodeAt(i) - cijfers.charCodeAt(i - 1);
    if (verschil !== 1) op = false;
    if (verschil !== -1) af = false;
  }
  return op || af;
}

/** De melding onder het veld, in de taal van de pagina, voor de formulieren zonder eigen tekstbestand. */
export const TELEFOON_FOUT = {
  nl: "Vul een geldig telefoonnummer in, bijvoorbeeld 0470 12 34 56.",
  en: "Enter a valid phone number, for example +32 470 12 34 56.",
} as const;

export function telefoonOk(s: string): boolean {
  return telefoonNetjes(s) !== "";
}

/**
 * Een website is goed als er een echte domeinnaam in staat: "jouwbedrijf.be",
 * "www.jouwbedrijf.be" en "https://jouwbedrijf.be/contact" mogen allemaal.
 * Verplicht op elk formulier behalve dat van de gratis resources (Alex, 25/11).
 * Eén controle voor de hele site (browser en server): die van lib/cursus-aanvraag.ts.
 */
export { websiteOk } from "./cursus-aanvraag";
