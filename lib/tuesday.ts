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
/**
 * De labels voor Google in dezelfde keuzelijst (25/12): "Google" = gewoon zoeken (kanaal "google"),
 * "Google Ads" = een betaalde advertentie (kanaal "google-ads"). Apart, want Alex telt de aanvragen
 * uit Google Ads niet mee voor zijn doel. Bestaat een van beide niet in de keuzelijst, dan valt
 * `naarTuesday` terug op "Other" en leest Tuesday het kanaal uit de link (kolom Page).
 */
export const GOOGLE_LABEL = "Google";
export const GOOGLE_ADS_LABEL = "Google Ads";
/**
 * De labels die jonger zijn dan de keuzelijst, met hun kanaal: weigert Tuesday er een, dan wordt het "Other"
 * en komt het kanaal als ?bron= in de link (kolom Page), waar Tuesday het uit leest. Zo blijft een aanvraag
 * uit Google Ads met enkel een gclid (dat we uit de link halen) ook dan herkenbaar.
 */
const KWETSBARE_BRONNEN: Record<string, string> = { [META_ADS_LABEL]: "meta-ads", [GOOGLE_LABEL]: "google", [GOOGLE_ADS_LABEL]: "google-ads" };

/** Dezelfde link met ?bron=<kanaal>, als de link zelf nog geen bron noemt. Een ongeldige of te lange link komt ongewijzigd terug. */
function metBron(link: unknown, kanaal: string): unknown {
  if (typeof link !== "string") return link;
  try {
    const u = new URL(link);
    if (u.searchParams.has("bron")) return link;
    u.searchParams.set("bron", kanaal);
    // Niet afknippen (29/12): een halve waarde ("google" van "google-ads") is een ander kanaal. Te lang = de link zoals hij was.
    return u.href.length <= 500 ? u.href : link;
  } catch {
    return link;
  }
}

// ?bron= uit de link naar het label van de keuzelijst "Source" op Socials.
const KANALEN: Record<string, string> = {
  "meta-ads": META_ADS_LABEL,
  "google-ads": GOOGLE_ADS_LABEL,
  google: GOOGLE_LABEL,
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
 * Wie een nieuwe aanvraag opvolgt: het gebruikers-id van Luka in Tuesday (Luka via Alex, 10/12: hij mag
 * standaard Owner zijn). De kolom "Owner" op Socials (kolom-id `owner`, soort personen) verwacht een
 * gebruikers-id, geen naam of mailadres. Let op: Tuesday kijkt een id niet na, een verkeerd id geeft
 * "Unknown" als Owner. Null = geen Owner meesturen.
 */
export const NIEUWE_LEAD_OWNER_ID: number | null = 90000000030; // Luka (Tuesday-gebruiker), 10/12/2026

export type EersteStap = { next_step: string; next_step_date: string; owner?: number };

/**
 * Luka, 10/12: een nieuwe lead krijgt meteen Next step "Day 0", als Next step date de dag van
 * binnenkomst (Brusselse dag, JJJJ-MM-DD) en Luka als Owner, zodat hij in zijn overzicht opduikt.
 * Enkel bij het aanmaken van een aanvraag; de mailinglijst is geen lead en krijgt dit niet.
 */
export function eersteStap(nu: Date = new Date(), ownerId: number | null = NIEUWE_LEAD_OWNER_ID): EersteStap {
  const stap: EersteStap = { next_step: EERSTE_STAP_LABEL, next_step_date: nu.toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" }) };
  // Enkel een echt id: een leeg of vreemd getal zou als "Unknown" op het bord komen.
  if (typeof ownerId === "number" && Number.isSafeInteger(ownerId) && ownerId > 0) stap.owner = ownerId;
  return stap;
}

/**
 * Hetzelfde item zonder wat Tuesday kan weigeren als een keuzelijst of kolom verandert: de bron
 * "Meta-ads", "Google" of "Google Ads" wordt "Other" (met het kanaal als ?bron= in de link), de eerste stap (Next step, Next step date) valt weg en de Owner valt weg.
 * `fout` is de melding van Tuesday: noemt ze één of twee van die kolommen, dan blijft de rest staan.
 * Noemt ze er geen (of alle drie), dan gaat alles weg. Null als er niets te schrappen is.
 */
export function zonderKwetsbareLabels(body: unknown, fout = ""): unknown {
  const b = body as { values?: Record<string, unknown> } | null;
  if (!b || typeof b !== "object" || !b.values) return null;
  const overStap = /"Next step/i.test(fout);
  // In het JSON-antwoord staan de aanhalingstekens met een backslash ervoor.
  const overBron = /"Source\\?"/i.test(fout);
  const overOwner = /"Owner\\?"/i.test(fout);
  // Geen enkele kolom herkend in de melding: dan weten we niet welke, en gaat alles weg.
  const alles = !overStap && !overBron && !overOwner;
  const kanaal = typeof b.values.bron === "string" ? KWETSBARE_BRONNEN[b.values.bron] : undefined;
  const bronWeg = !!kanaal && (alles || overBron);
  const stap = ("next_step" in b.values || "next_step_date" in b.values) && (alles || overStap);
  const owner = "owner" in b.values && (alles || overOwner);
  if (!bronWeg && !stap && !owner) return null;
  const values: Record<string, unknown> = { ...b.values };
  if (owner) delete values.owner;
  if (stap) {
    delete values.next_step;
    delete values.next_step_date;
  }
  if (bronWeg && kanaal) {
    values.bron = "Other";
    if ("pagina" in values) values.pagina = metBron(values.pagina, kanaal);
  }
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
    // Geweigerd (400): wellicht bestaat het label "Meta-ads", "Google" of "Google Ads" (Source) of "Day 0" (Next step) niet
    // (meer) in de keuzelijst, of is de kolom Owner weg. Eén keer opnieuw zonder, binnen dezelfde
    // tijdslimiet: een lead mag daar niet op stranden.
    const fout = res.status === 400 ? await res.text().catch(() => "") : "";
    const terugval = res.status === 400 ? zonderKwetsbareLabels(body, fout) : null;
    if (terugval) {
      // Geen foutmelding in de log: daar kan een waarde van de bezoeker in staan.
      console.error(`${wie}: Tuesday weigerde het item, opnieuw zonder wat geweigerd werd (eerste stap, Owner of een bron die niet in de keuzelijst staat)`);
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
