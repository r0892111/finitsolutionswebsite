/**
 * De herkomst van een bezoek: via welk kanaal, welke post of welke advertentie iemand binnenkwam.
 * Eén plek voor de hele site (2/12, nu er Meta-advertenties naar de hub lopen), zodat elke lead
 * zijn bron houdt, ook als die eerst rondklikt en pas later een formulier invult.
 *
 * Het kanaal (`bron`), in deze volgorde (zie `kanaalUit`):
 * 1. "meta-ads": een betaalde advertentie op Facebook of Instagram. Alleen zeker via de
 *    utm's die we zelf in de advertentie-URL zetten: utm_source = meta/facebook/fb/instagram/ig/…
 *    samen met utm_medium = paid/cpc/paid_social/…, of utm_source=meta-ads, of ?bron=meta-ads.
 *    Ook ?bron=meta: zo staat de link in de advertenties die sinds 2/12 lopen
 *    (finitsolutions.be/hub/?bron=meta), en onze gewone posts gebruiken die waarde nooit.
 * 2. "google-ads": een betaalde advertentie bij Google (25/12, apart van gewoon zoeken: Alex telt
 *    de aanvragen uit Google Ads niet mee voor zijn doel). Zeker via een klik-id van Google Ads in
 *    de link (gclid, gbraid, wbraid: Google hangt die enkel aan een klik op een advertentie), via
 *    utm_source=google (of bing) samen met utm_medium = cpc/ppc/paid/…, of via
 *    utm_source=google-ads of ?bron=google-ads. Dezelfde regels als Tuesday (finit-crm, `channelOf`).
 * 3. ?bron= van onze eigen links (instagram, tiktok, …), dan utm_source.
 * 4. De vorige site (Instagram, Facebook, LinkedIn, Google, …). "google" is dus gewoon zoeken:
 *    iemand die op een gewoon zoekresultaat klikte. Enkel de zoekpagina zelf (google.be, www.google.com,
 *    de zoek-app op Android): een klik vanuit Gmail of Google Docs is geen zoekklik.
 * 5. "meta" bij een fbclid zonder iets anders: de klik kwam uit een app van Meta, maar een fbclid
 *    hangt ook aan gewone (organische) links, dus dat is geen bewijs van een advertentie.
 *    Anders "direct".
 *
 * De eerste herkomst van het bezoek blijft gelden. Twee uitzonderingen: wie eerst rechtstreeks
 * binnenkwam en daarna via een link met een bron, krijgt die bron; en een klik op een advertentie
 * (Meta of Google) gaat voor op een eerdere gewone bron. Tussen twee advertenties blijft de eerste.
 *
 * `leesHerkomst` loopt bij het openen van elke pagina voor elke bezoeker (contexts/consent-context.tsx),
 * zodat ook wie op de homepage landt en pas later een formulier invult zijn bron houdt.
 *
 * Bewaard in sessionStorage (`finit_hub_herkomst`, de sleutel die de hub al gebruikte): weg zodra
 * het tabblad sluit. Geen cookie, geen localStorage. Alleen in de browser gebruiken: in een
 * useEffect of bij het versturen. Alles hier komt van de bezoeker en is dus nooit te vertrouwen:
 * de server kuist het opnieuw op (netlify/functions/contact-submit.ts).
 */

import { zonderKlikIds } from "./eigen-pagina";

export interface Herkomst {
  /** Het kanaal als korte slug: meta-ads, google-ads, instagram, meta, google, direct, … */
  bron: string;
  /** De code van de post (R012, C03), of leeg. */
  reel: string;
  /** De eerste URL van dit bezoek, met de utm's (utm_campaign, utm_content, …) maar zonder klik-id's (fbclid, gclid, …). */
  landing: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
}

/** De slug voor een betaalde advertentie op Facebook of Instagram. */
export const META_ADS = "meta-ads";
/** De slug voor een betaalde advertentie bij Google (Google Ads), apart van gewoon zoeken ("google"). */
export const GOOGLE_ADS = "google-ads";
/** De klik-id's die Google Ads zelf aan de link van een advertentie hangt (gbraid en wbraid: iPhone, zonder cookie). */
export const GOOGLE_KLIK_IDS = ["gclid", "gbraid", "wbraid"] as const;

const OPSLAG = "finit_hub_herkomst";

/** utm_source van een advertentie op Meta. fb, ig, msg en an zijn wat Meta zelf invult bij {{site_source_name}}. */
const META_BRONNEN = new Set(["meta", "facebook", "fb", "instagram", "ig", "messenger", "msg", "an", "audience_network", "threads"]);
/** utm_source (of ?bron=) die op zichzelf al "advertentie op Meta" zegt. */
const META_ADS_BRONNEN = new Set([META_ADS, "meta_ads", "metaads", "fb-ads", "fb_ads", "facebook-ads", "facebook_ads", "ig-ads", "ig_ads", "instagram-ads", "instagram_ads"]);
/** utm_medium van betaald verkeer. */
const BETAALD = /^(paid|paid[-_]?social|paid[-_]?search|cpc|ppc|cpm|sea|ads?|advertentie)$/;
/** utm_source (of ?bron=) die op zichzelf al "advertentie bij Google" zegt. */
const GOOGLE_ADS_BRONNEN = new Set([GOOGLE_ADS, "google_ads", "googleads", "adwords", "google-adwords", "google_adwords"]);
/** utm_source (of ?bron=) van een zoekmachine: samen met een betaald utm_medium is dat een zoekadvertentie. */
const ZOEK_BRONNEN = new Set(["google", "bing"]);

/** De vorige site naar ons kanaal. */
const VERWIJZERS: Array<[RegExp, string]> = [
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "facebook"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$|^com\.google\.android\.googlequicksearchbox$/, "google"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "x"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
];

/** Alleen kleine letters, cijfers, - en _: zo kan er niets vreemds in een link of mail belanden. */
function slug(v: unknown, max: number): string {
  return typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, max) : "";
}

/** Een utm-veld: één regel, hooguit 100 tekens, zonder tekens die in HTML iets betekenen. */
function utm(v: unknown): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>"'`]/g, "").replace(/\s+/g, " ").trim().slice(0, 100) : "";
}

/** Het kanaal uit wat de link en de vorige site zeggen. Zie de volgorde bovenaan dit bestand. */
export function kanaalUit(l: { bron?: string | null; utmSource?: string | null; utmMedium?: string | null; verwijzer?: string; fbclid?: boolean; gclid?: boolean }): string {
  const bron = slug(l.bron, 40);
  const source = slug(l.utmSource, 40);
  const medium = slug(l.utmMedium, 40);
  if (bron === "meta" || META_ADS_BRONNEN.has(bron) || META_ADS_BRONNEN.has(source) || (META_BRONNEN.has(source) && BETAALD.test(medium))) return META_ADS;
  // Google Ads: een klik-id van Google is het bewijs (ook zonder utm's: automatisch taggen), anders wat de link zelf zegt.
  const zoek = ZOEK_BRONNEN.has(source) || ZOEK_BRONNEN.has(bron);
  if (l.gclid || GOOGLE_ADS_BRONNEN.has(bron) || GOOGLE_ADS_BRONNEN.has(source) || (zoek && BETAALD.test(medium))) return GOOGLE_ADS;
  return bron || source || l.verwijzer || (l.fbclid ? "meta" : "") || "direct";
}

/** Een betaalde advertentie (Meta of Google): die gaat voor op een eerdere gewone bron. */
const isAdvertentie = (bron: string) => bron === META_ADS || bron === GOOGLE_ADS;

/** Maakt een herkomst (uit de link of uit de opslag) netjes en kort. */
function opgekuist(r: Record<string, unknown>): Herkomst {
  return {
    bron: slug(r.bron, 40) || "direct",
    reel: slug(r.reel, 12).toUpperCase(),
    landing: typeof r.landing === "string" && /^https?:\/\//i.test(r.landing) ? r.landing.slice(0, 500) : "",
    utm_source: utm(r.utm_source),
    utm_medium: utm(r.utm_medium),
    utm_campaign: utm(r.utm_campaign),
    utm_content: utm(r.utm_content),
    utm_term: utm(r.utm_term),
  };
}

function uitVerwijzer(): string {
  try {
    const host = new URL(document.referrer).hostname.toLowerCase();
    if (host === window.location.hostname) return "";
    return VERWIJZERS.find(([re]) => re.test(host))?.[1] ?? "";
  } catch {
    return ""; // geen vorige site
  }
}

/** De herkomst zoals de huidige link ze geeft. */
function uitDezeLink(): Herkomst {
  const p = new URLSearchParams(window.location.search);
  return opgekuist({
    bron: kanaalUit({
      bron: p.get("bron"),
      utmSource: p.get("utm_source"),
      utmMedium: p.get("utm_medium"),
      verwijzer: uitVerwijzer(),
      fbclid: !!p.get("fbclid"),
      gclid: GOOGLE_KLIK_IDS.some((k) => !!p.get(k)),
    }),
    reel: p.get("reel"),
    landing: zonderKlikIds(window.location.href),
    utm_source: p.get("utm_source"),
    utm_medium: p.get("utm_medium"),
    utm_campaign: p.get("utm_campaign"),
    utm_content: p.get("utm_content"),
    utm_term: p.get("utm_term"),
  });
}

function uitOpslag(): Herkomst | null {
  try {
    const bewaard = JSON.parse(sessionStorage.getItem(OPSLAG) ?? "null") as Record<string, unknown> | null;
    if (bewaard && typeof bewaard === "object") return opgekuist(bewaard);
  } catch {
    /* geen opslag (privévenster, geblokkeerd): dan geldt het geheugen hieronder */
  }
  return null;
}

// Voor als sessionStorage niet werkt: dan onthouden we het zolang de pagina open is.
let geheugen: Herkomst | null = null;

/** De herkomst van dit bezoek. De eerste keer wordt ze vastgelegd, daarna komt telkens dezelfde terug. */
export function leesHerkomst(): Herkomst {
  const nu = uitDezeLink();
  let eerste = geheugen ?? uitOpslag();
  if (!eerste || (eerste.bron === "direct" && nu.bron !== "direct") || (isAdvertentie(nu.bron) && !isAdvertentie(eerste.bron))) {
    eerste = nu;
    try {
      sessionStorage.setItem(OPSLAG, JSON.stringify(nu));
    } catch {
      /* geen opslag */
    }
  }
  geheugen = eerste;
  return eerste;
}

/**
 * Wat een leadformulier meestuurt naast zijn eigen velden: de eerste link van het bezoek als
 * `pagina` (daar staan utm_campaign en utm_content in, dus welke advertentie) en de herkomst.
 */
export function herkomstVelden() {
  const h = leesHerkomst();
  return {
    pagina: h.landing || zonderKlikIds(window.location.href).slice(0, 500),
    herkomst: {
      bron: h.bron,
      reel: h.reel,
      utm_source: h.utm_source,
      utm_medium: h.utm_medium,
      utm_campaign: h.utm_campaign,
      utm_content: h.utm_content,
      utm_term: h.utm_term,
    },
  };
}
