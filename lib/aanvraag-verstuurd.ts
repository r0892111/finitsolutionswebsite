/**
 * Onthoudt in dit tabblad dat er al een aanvraag vertrok (Alex 19/12: dubbele aanvragen).
 *
 * Wat er gebeurde: iemand verstuurde het hubformulier, tikte in het bedanktvenster op "Lees hoe we
 * te werk gaan" (naar de homepage), zag daar "Boek een conversatie" en vulde 63 s later het
 * formulier op de homepage nog eens in. Twee leads in Tuesday, twee mails.
 *
 * Daarom: na een gelukte aanvraag zetten we in sessionStorage (`finit_aanvraag_verstuurd`) wanneer en
 * op welk formulier. Een ander leadformulier in hetzelfde tabblad toont dan eerst "We hebben je
 * aanvraag al ontvangen", met een knop om toch iets toe te voegen. Geen naam, geen adres, geen
 * nummer: alleen het tijdstip en de plek. Weg zodra het tabblad sluit. Meten mag nooit iets breken:
 * werkt de opslag niet, dan toont elk formulier zich gewoon.
 */

export type AanvraagPlek = "hub" | "home" | "vraag" | "popup";

const OPSLAG = "finit_aanvraag_verstuurd";
/** Hoe lang een aanvraag "net verstuurd" blijft (ook als het tabblad lang openstaat). */
const GELDIG_MS = 24 * 3600 * 1000;

export function markeerVerstuurd(plek: AanvraagPlek): void {
  try {
    sessionStorage.setItem(OPSLAG, JSON.stringify({ t: Date.now(), plek }));
  } catch {
    // Opslag uit (privévenster, volle opslag): dan niets.
  }
}

/** De aanvraag die in dit tabblad al vertrok (hooguit 24 uur oud), of null. */
export function alVerstuurd(): { t: number; plek: AanvraagPlek } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(OPSLAG) ?? "null") as { t?: unknown; plek?: unknown } | null;
    if (!v || typeof v.t !== "number" || Date.now() - v.t > GELDIG_MS || Date.now() < v.t) return null;
    const plek = ["hub", "home", "vraag", "popup"].includes(String(v.plek)) ? (v.plek as AanvraagPlek) : "home";
    return { t: v.t, plek };
  } catch {
    return null;
  }
}

/** Bleef de browser stil (time-out), dan kan de aanvraag toch zijn aangekomen: dat zeggen we eerlijk. */
export function isTimeout(err: unknown): boolean {
  return err instanceof DOMException ? err.name === "AbortError" || err.name === "TimeoutError" : false;
}
