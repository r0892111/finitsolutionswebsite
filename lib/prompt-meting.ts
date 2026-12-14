/**
 * Anonieme meting van een promptpagina uit de Instagram-DM (/p/brein/), wens Alex 14/12: "echt effectief
 * het gebruiksgedrag bekijken". Zelfde aanpak als de bezoekmeting van de hub (components/hub/kijkmeting.ts)
 * en het formulierpad (lib/formulier-pad.ts): geen cookie, één willekeurig nummer per tabblad in
 * sessionStorage, robots sturen niets, en naar /api/prompt-bezoek gaat per bezoek alleen:
 *   - welke promptpagina, het kanaal, de code van de reel, de route (via=dm) en de advertentie uit de link;
 *   - gsm of computer, en of de pagina in de browser van Instagram of Facebook open staat (ja/nee);
 *   - of het een echt bezoek was (scroll, tik of 5 s in beeld), hoe ver er gescrold werd (procent) en
 *     hoeveel seconden de pagina in beeld stond;
 *   - of de prompt in beeld kwam en tot het einde, hoe vaak hij gekopieerd werd, met welke knop (of door
 *     zelf te selecteren), na hoeveel seconden, en of kopiëren mislukte;
 *   - of de pdf gedownload werd, of er op een knop naar de video of het formulier getikt werd, of de
 *     video startte en tot hoeveel procent, of het formulier in beeld kwam, tot welke vraag, en of het
 *     verstuurd werd;
 *   - of de bezoeker wegging en terugkwam naar het tabblad (bv. om de prompt te plakken).
 * Geen antwoorden, geen tekst, geen IP-adres, geen user-agent. Meten mag nooit iets breken.
 *
 * HET CONTACTNUMMER VAN MANYCHAT (`mc`) GAAT HIER NIET MEE. Dat nummer wijst een persoon aan; het gaat
 * enkel mee met een aanvraag die de bezoeker zelf verstuurt (lib/dm-contact.ts). Gedrag per persoon
 * volgen is een aparte keuze die UIT staat (MC_GEDRAG hieronder). Aanzetten vraagt:
 *   1. Alex' uitdrukkelijke ja;
 *   2. de privacyverklaring: de alinea "Gedrag per persoon" (staat klaar als commentaar in
 *      app/(legal)/privacy/page.tsx) en een zin in de DM zelf ("we zien of je de prompt opende");
 *   3. waarschijnlijk toestemming, want het is dan geen anonieme telling meer (niet juridisch nagekeken);
 *   4. NEXT_PUBLIC_PROMPT_MC_GEDRAG=1 bij de build EN PROMPT_MC_GEDRAG=1 in de functies van Netlify.
 */
import { leesHerkomst } from "@/lib/herkomst";
import { leesMc } from "@/lib/dm-contact";

/** Uit: het contactnummer gaat niet mee met de meting. Zie de uitleg bovenaan. */
const MC_GEDRAG = process.env.NEXT_PUBLIC_PROMPT_MC_GEDRAG === "1";

const URL_METING = "/api/prompt-bezoek";
const SLEUTEL = "finit_prompt_bezoek";
const WACHT_MS = 800;
const LEVEN_MS = 5000;
const MAX_KOPIES = 50;
/** Na zoveel seconden in beeld gaat de tijd opnieuw mee (daartussen enkel bij een gebeurtenis of bij het weggaan). */
const TIJD_MERKEN = [5, 15, 30, 60, 120, 180, 300, 600, 1200, 1800];

export type KopieManier = "boven" | "onder" | "selectie";
export type CtaDoel = "video" | "formulier";

interface Merkje {
  id: string;
  dag: string;
  /** Hoe vaak er in dit tabblad al gekopieerd werd (overleeft een herlading). */
  kopies: number;
}

interface Stand {
  merkje: Merkje;
  pagina: string;
  bron: string;
  reel: string;
  via: string;
  ad: string;
  campagne: string;
  inapp: boolean;
  echt: boolean;
  scroll: number;
  /** Milliseconden met de pagina in beeld. */
  inBeeldMs: number;
  promptGezien: boolean;
  promptEinde: boolean;
  kopies: number;
  kopieManier: KopieManier | null;
  kopieNaS: number | null;
  kopieMislukt: boolean;
  pdf: boolean;
  cta: CtaDoel | null;
  videoGestart: boolean;
  video: number | null;
  formGezien: boolean;
  formStap: number;
  formVerstuurd: boolean;
  terug: boolean;
  vuil: boolean;
  timer: number | null;
  tijdMerk: number;
  verstuurdScroll: number;
}

let stand: Stand | null = null;

function isRobot(): boolean {
  try {
    if (navigator.webdriver) return true;
    return /bot|crawl|spider|slurp|facebookexternalhit|meta-externalagent|facebookcatalog|headless|lighthouse|pagespeed|preview/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

function nieuwId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function apparaat(): "gsm" | "desktop" {
  return window.matchMedia("(max-width: 767px), (pointer: coarse) and (max-width: 1024px)").matches ? "gsm" : "desktop";
}

/** De browser binnen de app van Instagram of Facebook. Alleen ja of nee gaat mee, nooit de user-agent zelf. */
function inAppBrowser(): boolean {
  try {
    return /Instagram|FBAN|FBAV|FB_IAB/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

function leesMerkje(): Merkje | null {
  try {
    const m = JSON.parse(window.sessionStorage.getItem(SLEUTEL) ?? "null") as Merkje | null;
    return m && typeof m.id === "string" && typeof m.dag === "string" ? { id: m.id, dag: m.dag, kopies: Number.isFinite(m.kopies) ? m.kopies : 0 } : null;
  } catch {
    return null;
  }
}

function bewaarMerkje(m: Merkje) {
  try {
    window.sessionStorage.setItem(SLEUTEL, JSON.stringify(m));
  } catch {
    /* geen opslag: dan telt een herlading als een nieuw bezoek */
  }
}

/** Wat er naar de server gaat. Apart, zodat een test kan nakijken dat er niets van een persoon in zit. */
function lijf(s: Stand): Record<string, unknown> {
  return {
    id: s.merkje.id,
    dag: s.merkje.dag,
    pagina: s.pagina,
    bron: s.bron,
    reel: s.reel,
    via: s.via,
    apparaat: apparaat(),
    inapp: s.inapp,
    ad: s.ad,
    campagne: s.campagne,
    echt: s.echt,
    scroll: s.scroll,
    tijd_s: Math.round(s.inBeeldMs / 1000),
    prompt_gezien: s.promptGezien,
    prompt_einde: s.promptEinde,
    kopies: s.kopies,
    kopie_manier: s.kopieManier,
    kopie_na_s: s.kopieNaS,
    kopie_mislukt: s.kopieMislukt,
    pdf: s.pdf,
    cta: s.cta,
    video_gestart: s.videoGestart,
    video: s.video,
    form_gezien: s.formGezien,
    form_stap: s.formStap,
    form_verstuurd: s.formVerstuurd,
    terug: s.terug,
    // Staat uit (zie bovenaan). Alleen met de schakelaar gaat het contactnummer mee.
    ...(MC_GEDRAG ? { mc: leesMc() } : {}),
  };
}

function stuur(viaBaken = false) {
  const s = stand;
  if (!s) return;
  if (s.timer !== null) window.clearTimeout(s.timer);
  s.timer = null;
  s.vuil = false;
  s.verstuurdScroll = s.scroll;
  const body = JSON.stringify(lijf(s));
  try {
    if (viaBaken && navigator.sendBeacon && navigator.sendBeacon(URL_METING, new Blob([body], { type: "application/json" }))) return;
    void fetch(URL_METING, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* meten mag nooit iets breken */
  }
}

/** Er veranderde iets: kort daarna versturen (meteen bij `nu`). */
function vuil(nu = false) {
  const s = stand;
  if (!s) return;
  s.vuil = true;
  if (nu) {
    stuur();
    return;
  }
  if (s.timer === null) s.timer = window.setTimeout(() => stuur(), WACHT_MS);
}

function scrollProcent(): number {
  const hoogte = document.documentElement.scrollHeight;
  if (hoogte <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((100 * (window.scrollY + window.innerHeight)) / hoogte)));
}

/**
 * Start de meting van dit bezoek. Geeft de opruimfunctie terug (voor useEffect). `videoProcent` leest
 * hoe ver de video in dit bezoek bekeken werd (null = niet gestart): zo hoeft de speler niets te weten
 * van deze meting.
 */
export function startPromptMeting(o: { pagina: string; videoProcent: () => number | null }): () => void {
  if (typeof window === "undefined" || isRobot() || stand) return () => undefined;
  try {
    const h = leesHerkomst();
    const bestaand = leesMerkje();
    const merkje: Merkje = bestaand ?? { id: nieuwId(), dag: new Date().toISOString().slice(0, 10), kopies: 0 };
    if (!bestaand) bewaarMerkje(merkje);
    const s: Stand = {
      merkje,
      pagina: o.pagina,
      bron: h.bron,
      reel: h.reel,
      via: h.via,
      ad: h.utm_content,
      campagne: h.utm_campaign,
      inapp: inAppBrowser(),
      echt: false,
      scroll: scrollProcent(),
      inBeeldMs: 0,
      promptGezien: false,
      promptEinde: false,
      kopies: merkje.kopies,
      kopieManier: null,
      kopieNaS: null,
      kopieMislukt: false,
      pdf: false,
      cta: null,
      videoGestart: false,
      video: null,
      formGezien: false,
      formStap: 0,
      formVerstuurd: false,
      terug: false,
      vuil: false,
      timer: null,
      tijdMerk: 0,
      verstuurdScroll: 0,
    };
    stand = s;
    stuur(); // de pagina ging open

    const opties = { capture: true, passive: true } as const;
    const LEVEN = ["scroll", "pointerdown", "keydown", "touchstart"];
    const leeft = () => {
      if (s.echt) return;
      s.echt = true;
      LEVEN.forEach((e) => document.removeEventListener(e, leeft, opties));
      vuil(true);
    };
    LEVEN.forEach((e) => document.addEventListener(e, leeft, opties));

    const opScroll = () => {
      const p = scrollProcent();
      if (p <= s.scroll) return;
      s.scroll = p;
      // Niet bij elke pixel: pas als er 10 punten bij zijn, of onderaan.
      if (p - s.verstuurdScroll >= 10 || p === 100) vuil();
    };
    window.addEventListener("scroll", opScroll, { passive: true });

    let wasWeg = false;
    const elkeSeconde = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      s.inBeeldMs += 1000;
      if (!s.echt && s.inBeeldMs >= LEVEN_MS) leeft();
      const sec = s.inBeeldMs / 1000;
      const merk = TIJD_MERKEN.filter((m) => sec >= m).length;
      if (merk > s.tijdMerk) {
        s.tijdMerk = merk;
        vuil();
      }
      const procent = o.videoProcent();
      if (procent !== null && (!s.videoGestart || procent > (s.video ?? 0))) {
        const sprong = !s.videoGestart || procent - (s.video ?? 0) >= 5 || procent === 100;
        s.videoGestart = true;
        s.video = Math.max(s.video ?? 0, procent);
        if (sprong) vuil();
        else s.vuil = true;
      }
    }, 1000);

    const opZicht = () => {
      if (document.visibilityState === "hidden") {
        wasWeg = true;
        stuur(true);
      } else if (wasWeg && !s.terug) {
        s.terug = true;
        vuil();
      }
    };
    const opWeg = () => stuur(true);
    document.addEventListener("visibilitychange", opZicht);
    window.addEventListener("pagehide", opWeg);

    return () => {
      LEVEN.forEach((e) => document.removeEventListener(e, leeft, opties));
      window.removeEventListener("scroll", opScroll);
      window.clearInterval(elkeSeconde);
      document.removeEventListener("visibilitychange", opZicht);
      window.removeEventListener("pagehide", opWeg);
      if (s.vuil) stuur(true);
      stand = null;
    };
  } catch {
    return () => undefined; // meten mag nooit iets breken
  }
}

/** De prompt werd gekopieerd (met een knop, of door zelf te selecteren). */
export function meldKopie(manier: KopieManier) {
  const s = stand;
  if (!s) return;
  s.kopies = Math.min(MAX_KOPIES, s.kopies + 1);
  s.kopieManier ??= manier;
  s.kopieNaS ??= Math.round(s.inBeeldMs / 1000);
  s.merkje.kopies = s.kopies;
  bewaarMerkje(s.merkje);
  vuil(true);
}

/** Kopiëren met de knop lukte niet (de browser weigerde): dan moet de bezoeker zelf selecteren. */
export function meldKopieMislukt() {
  if (!stand) return;
  stand.kopieMislukt = true;
  vuil();
}

export function meldPdf() {
  if (!stand) return;
  stand.pdf = true;
  vuil(true);
}

/** Een tik op een knop naar de video of naar het formulier. De eerste knop blijft staan. */
export function meldCta(doel: CtaDoel) {
  if (!stand) return;
  stand.cta ??= doel;
  vuil();
}

/** Het formulier op de promptpagina (uit lib/formulier-pad.ts): in beeld, verste vraag, verstuurd. */
export function meldFormulier(wat: { gezien?: boolean; stap?: number; verstuurd?: boolean }) {
  const s = stand;
  if (!s) return;
  if (wat.gezien) s.formGezien = true;
  if (wat.stap && wat.stap > s.formStap) s.formStap = Math.min(12, Math.round(wat.stap));
  if (wat.verstuurd) s.formVerstuurd = true;
  vuil(wat.verstuurd === true);
}

/**
 * Kijkt of de prompt in beeld komt (een stuk ervan in de middelste helft van het scherm) en of het einde
 * in beeld komt. Geeft de opruimfunctie terug.
 */
export function promptInBeeld(blok: Element | null, einde: Element | null): () => void {
  if (!blok || typeof IntersectionObserver === "undefined") return () => undefined;
  const kijkers: IntersectionObserver[] = [];
  const kijk = (el: Element, marge: string, bij: (s: Stand) => void) => {
    const k = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || !stand) return;
        k.disconnect();
        bij(stand);
        vuil();
      },
      { rootMargin: marge }
    );
    k.observe(el);
    kijkers.push(k);
  };
  kijk(blok, "-25% 0px -25% 0px", (s) => (s.promptGezien = true));
  if (einde) kijk(einde, "0px", (s) => (s.promptEinde = true));
  return () => kijkers.forEach((k) => k.disconnect());
}
