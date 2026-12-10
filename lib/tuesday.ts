/**
 * Tuesday (crm.finitsolutions.be), het eigen CRM van Finit. De formulieren van de
 * site sturen hier hun inzendingen naartoe, naast de mail en monday.
 *
 * Eén sleutel voor alle borden van de website (gebruiker "Website (formulieren)":
 * Socials, Content en Applications). In Netlify heet hij CRM_API_TOKEN, of nog
 * CRM_SOCIALS_TOKEN (de eerste naam). Nooit loggen, nooit naar de browser.
 *
 * Mislukt Tuesday, dan merkt de bezoeker niets: de functies loggen alleen de
 * status of de soort fout, zonder persoonsgegevens en zonder sleutel.
 */
const BASIS = "https://crm.finitsolutions.be/api";
// De browser wacht maximaal 10 s, en mail en monday moeten nog kunnen.
const TIMEOUT_MS = 5000;

export type TuesdayStatus = "off" | "ok" | "failed";

/** De borden en routes die de website gebruikt. */
export const TUESDAY = {
  socials: "/boards/90000000549/items",
  applications: "/boards/90000000018/items",
  /** Jords route voor websiteleads: schrijft naar Content, regelt status en dubbels (10 min). */
  websiteLead: "/intake/website-lead",
} as const;

/**
 * Het label voor betaalde advertenties op Facebook en Instagram in de keuzelijst "Source" op
 * Socials (kanaal "meta-ads", zie lib/herkomst.ts). Tuesday weigert een item met een label dat
 * niet in de keuzelijst staat: zolang dit label daar niet bestaat, valt `naarTuesday` terug op "Other".
 */
export const META_ADS_LABEL = "Meta-ads";

// ?bron= uit de link naar het label van de keuzelijst "Source" op Socials.
const KANALEN: Record<string, string> = {
  "meta-ads": META_ADS_LABEL,
  tiktok: "TikTok",
  instagram: "Instagram",
  ig: "Instagram",
  youtube: "YouTube",
  yt: "YouTube",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  fb: "Facebook",
  x: "X",
  twitter: "X",
  threads: "Threads",
};

export function kanaalLabel(slug: string): string {
  if (!slug || slug === "direct") return "Website";
  return KANALEN[slug] ?? "Other";
}

export function tuesdaySleutel(): string | undefined {
  return process.env.CRM_API_TOKEN ?? process.env.CRM_SOCIALS_TOKEN;
}

/** Het label in de keuzelijst "Next step" op Socials voor een lead die net binnenkomt. */
export const EERSTE_STAP_LABEL = "Day 0";

/**
 * Luka, 10/12: een nieuwe lead krijgt meteen Next step "Day 0" en als Next step date de dag van
 * binnenkomst (Brusselse dag, JJJJ-MM-DD), zodat hij in zijn overzicht opduikt. Enkel bij het
 * aanmaken van een aanvraag; de mailinglijst is geen lead en krijgt dit niet.
 */
export function eersteStap(nu: Date = new Date()): { next_step: string; next_step_date: string } {
  return { next_step: EERSTE_STAP_LABEL, next_step_date: nu.toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" }) };
}

/**
 * Hetzelfde item zonder wat Tuesday kan weigeren als een keuzelijst verandert: de bron "Meta-ads"
 * wordt "Other" en de eerste stap (Next step, Next step date) valt weg. `fout` is de melding van
 * Tuesday: noemt ze één van beide kolommen, dan blijft de andere staan. Null als er niets te schrappen is.
 */
export function zonderKwetsbareLabels(body: unknown, fout = ""): unknown {
  const b = body as { values?: Record<string, unknown> } | null;
  if (!b || typeof b !== "object" || !b.values) return null;
  const overStap = /"Next step/i.test(fout);
  // In het JSON-antwoord staan de aanhalingstekens met een backslash ervoor.
  const overBron = /"Source\\?"/i.test(fout);
  const beide = overStap === overBron;
  const metaAds = b.values.bron === META_ADS_LABEL && (beide || overBron);
  const stap = ("next_step" in b.values || "next_step_date" in b.values) && (beide || overStap);
  if (!metaAds && !stap) return null;
  const values: Record<string, unknown> = { ...b.values };
  if (stap) {
    delete values.next_step;
    delete values.next_step_date;
  }
  if (metaAds) values.bron = "Other";
  return { ...b, values };
}

/** Het adres van een item in Tuesday: het bord met het zijpaneel van het item open. */
export function tuesdayItemLink(pad: string, id: number | null): string {
  const bord = /^\/boards\/(\d+)\//.exec(pad)?.[1];
  if (!bord) return "https://crm.finitsolutions.be/";
  return `https://crm.finitsolutions.be/b/${bord}${id ? `?item=${id}` : ""}`;
}

/** POST naar Tuesday. "off" zonder sleutel; nooit een uitzondering. `wie` staat in de log. */
export async function naarTuesday(pad: string, body: unknown, wie: string): Promise<TuesdayStatus> {
  return (await naarTuesdayMetId(pad, body, wie)).status;
}

/** Zoals naarTuesday, met het id van het nieuwe item (null als Tuesday het niet teruggaf). */
export async function naarTuesdayMetId(
  pad: string,
  body: unknown,
  wie: string
): Promise<{ status: TuesdayStatus; id: number | null }> {
  const sleutel = tuesdaySleutel();
  if (!sleutel) return { status: "off", id: null };
  const timer = new AbortController();
  const timeout = setTimeout(() => timer.abort(), TIMEOUT_MS);
  const stuur = (inhoud: unknown) =>
    fetch(`${BASIS}${pad}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json" },
      body: JSON.stringify(inhoud),
      signal: timer.signal,
    });
  try {
    let res = await stuur(body);
    // Geweigerd (400): wellicht bestaat het label "Meta-ads" (Source) of "Day 0" (Next step) niet
    // (meer) in de keuzelijst. Eén keer opnieuw zonder, binnen dezelfde tijdslimiet: een lead mag
    // daar niet op stranden.
    const fout = res.status === 400 ? await res.text().catch(() => "") : "";
    const terugval = res.status === 400 ? zonderKwetsbareLabels(body, fout) : null;
    if (terugval) {
      // Geen foutmelding in de log: daar kan een waarde van de bezoeker in staan.
      console.error(`${wie}: Tuesday weigerde het item, opnieuw zonder het geweigerde label (eerste stap of bron "${META_ADS_LABEL}")`);
      res = await stuur(terugval);
    }
    if (!res.ok) {
      console.error(`${wie}: Tuesday gaf status`, res.status);
      return { status: "failed", id: null };
    }
    // Het item staat er; het id is enkel voor de link in de melding, dus een vreemd antwoord geeft null.
    const item = (await res.json().catch(() => null)) as { id?: unknown } | null;
    const id = typeof item?.id === "number" && Number.isSafeInteger(item.id) ? item.id : null;
    return { status: "ok", id };
  } catch (err) {
    console.error(`${wie}: Tuesday niet bereikt`, err instanceof Error ? err.name : "onbekende fout");
    return { status: "failed", id: null };
  } finally {
    clearTimeout(timeout);
  }
}
