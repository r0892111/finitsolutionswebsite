/**
 * De link voor de kolom "Page" in Tuesday. Hij komt uit de browser en is dus niet te vertrouwen:
 * alleen een adres op onze eigen site mag erin, en dan in zijn opgekuiste vorm.
 * Geen Node-code hier: de browser (lib/herkomst.ts) gebruikt `zonderKlikIds` ook.
 */

// Onze site en de previews van Netlify. Geen localhost: wie in het CRM op zo'n link klikt,
// opent iets op zijn eigen computer.
const EIGEN_HOST = /^((www\.)?finitsolutions\.be|([a-z0-9-]+--)?zesty-caramel-102bbb\.netlify\.app)$/;

/** De klik-id's van Meta, Google en andere advertentienetwerken: lang, per bezoeker uniek, en ze zeggen niets over de advertentie. */
const KLIK_IDS = ["fbclid", "gclid", "gbraid", "wbraid", "dclid", "msclkid", "ttclid", "twclid", "li_fat_id"];

/** Dezelfde link zonder klik-id's. Een ongeldige link komt ongewijzigd terug. */
export function zonderKlikIds(href: string): string {
  try {
    const u = new URL(href);
    if (!KLIK_IDS.some((k) => u.searchParams.has(k))) return href;
    for (const k of KLIK_IDS) u.searchParams.delete(k);
    return u.href;
  } catch {
    return href;
  }
}

/**
 * Het adres zoals `URL` het leest (dus zonder tabs of regeleinden, met < > " gecodeerd), zonder
 * klik-id's en hooguit 500 tekens. Alles wat niet op onze eigen site staat, geeft "".
 */
export function eigenPagina(url: string): string {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || !EIGEN_HOST.test(u.hostname) || u.username || u.password) return "";
    for (const k of KLIK_IDS) u.searchParams.delete(k);
    return u.href.slice(0, 500);
  } catch {
    return "";
  }
}

/** De vijf utm-velden, in de volgorde waarin ze in een link staan. */
export const UTM_VELDEN = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

/**
 * De utm's uit de herkomst van een bezoek (lib/herkomst.ts, uit de browser en dus niet te vertrouwen):
 * hooguit 100 tekens, op één regel, zonder stuurtekens of tekens die in HTML iets betekenen. Lege velden vallen weg.
 */
export function utmVelden(v: unknown): Array<[string, string]> {
  if (!v || typeof v !== "object") return [];
  const h = v as Record<string, unknown>;
  return UTM_VELDEN.map((k): [string, string] => {
    const w = h[k];
    return [k, typeof w === "string" ? w.replace(/[\u0000-\u001f\u007f<>"'`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) : ""];
  }).filter(([, w]) => w);
}

/**
 * De link voor de kolom "Page" met de utm's van het bezoek erin (29/12). Tuesday leest de advertentie uit die
 * link (utm_content = de naam van de ad, utm_term = de set, utm_campaign = de campagne). Wie via een advertentie
 * op /eindejaar/ landde en daarna op de homepage aanvroeg, kwam zonder utm's in Tuesday: de link was die van het
 * formulier (https://finitsolutions.be/#startgesprek), de utm's stonden enkel in de mail.
 *
 * Enkel aanvullen, nooit vervangen: een link die zelf al een utm draagt (de eerste link van de hub, of wie
 * rechtstreeks via de advertentie op deze pagina landde) blijft letter voor letter wat hij was, zodat de naam
 * van de advertentie exact die van Meta blijft. Zonder utm's in het bezoek blijft de link ook zoals hij is.
 * De rest van de link (het pad, ?bron=, #startgesprek) verandert niet. Past het niet meer in 500 tekens of is
 * de link niet te lezen, dan komt hij ongewijzigd terug: een aanvraag mag hier nooit op stuklopen.
 */
export function metUtms(link: string, utm: Array<[string, string]>): string {
  if (!link || !utm.length) return link;
  try {
    const u = new URL(link);
    if (UTM_VELDEN.some((k) => u.searchParams.has(k))) return link;
    for (const [k, w] of utm) if ((UTM_VELDEN as readonly string[]).includes(k) && w) u.searchParams.set(k, w);
    return u.href.length <= 500 ? u.href : link;
  } catch {
    return link;
  }
}
