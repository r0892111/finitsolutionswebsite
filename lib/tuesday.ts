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

/** Hetzelfde item met bron "Other", of null als de bron niet het label voor Meta-advertenties is. */
function zonderMetaAdsLabel(body: unknown): unknown {
  const b = body as { values?: Record<string, unknown> } | null;
  if (!b || typeof b !== "object" || !b.values || b.values.bron !== META_ADS_LABEL) return null;
  return { ...b, values: { ...b.values, bron: "Other" } };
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
    // Geweigerd (400) met de bron "Meta-ads": dat label staat wellicht nog niet in de keuzelijst
    // Source. Eén keer opnieuw met "Other", binnen dezelfde tijdslimiet: een lead mag daar niet op stranden.
    const terugval = res.status === 400 ? zonderMetaAdsLabel(body) : null;
    if (terugval) {
      console.error(`${wie}: Tuesday weigerde het item met bron "${META_ADS_LABEL}", opnieuw met "Other"`);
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
