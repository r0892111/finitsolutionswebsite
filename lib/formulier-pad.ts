/**
 * Anonieme meting van het pad door een stapformulier (hub en cursus), wens Alex 7/12: zien bij welke
 * vraag mensen afhaken, ook bij wie de cookiebanner negeert of weigert. Zelfde aanpak als de
 * bezoekmeting (components/hub/kijkmeting.ts): geen cookie, één willekeurig nummer per tabblad en per
 * formulier in sessionStorage, en naar /api/formulier-pad gaat alleen:
 *   - of het formulier in beeld kwam, tot welke vraag iemand kwam (met de korte namen van de vragen,
 *     niet de antwoorden), of het verstuurd werd;
 *   - de NAMEN van de ingevulde of foute velden op de laatste stap (naam, email, telefoon, website),
 *     nooit wat erin staat;
 *   - of er op een knop naar het formulier getikt werd, tot hoeveel procent de video bekeken werd,
 *     gsm of computer, het kanaal en de advertentie uit de link, en na hoeveel seconden verstuurd werd.
 * Geen antwoorden, geen tekst, geen IP-adres, geen user-agent. Meten mag nooit iets breken.
 */
import { leesHerkomst } from "@/lib/herkomst";

export type PadFormulier = "hub" | "cursus";
export type PadVeld = "naam" | "email" | "telefoon" | "website";
const PAD_VELDEN: readonly PadVeld[] = ["naam", "email", "telefoon", "website"];

const URL_PAD = "/api/formulier-pad";
const WACHT_MS = 800;
const sleutel = (f: PadFormulier) => `finit_pad_${f}`;

interface Merkje {
  id: string;
  dag: string;
  /** Wanneer dit pad begon (ms), om te weten na hoeveel seconden de aanvraag kwam. */
  t0: number;
}

interface Stand {
  merkje: Merkje;
  bron: string;
  reel: string;
  /** Staat het formulier op een andere pagina dan zijn eigen (bv. "prompt-brein"), dan die naam; anders leeg. */
  plek: string;
  gezien: boolean;
  stap: number;
  totaal: number;
  vragen: string[];
  velden: Set<PadVeld>;
  fouten: Set<PadVeld>;
  verstuurd: boolean;
  cta: boolean;
  video: number | null;
  na_s: number | null;
  vuil: boolean;
  timer: number | null;
}

const standen = new Map<PadFormulier, Stand>();
let luistert = false;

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

function merkjeVan(f: PadFormulier): Merkje {
  try {
    const m = JSON.parse(window.sessionStorage.getItem(sleutel(f)) ?? "null") as Merkje | null;
    if (m && typeof m.id === "string" && typeof m.dag === "string" && typeof m.t0 === "number") return m;
  } catch {
    /* geen opslag */
  }
  const nieuw: Merkje = { id: nieuwId(), dag: new Date().toISOString().slice(0, 10), t0: Date.now() };
  try {
    window.sessionStorage.setItem(sleutel(f), JSON.stringify(nieuw));
  } catch {
    /* geen opslag: dan telt een herlading als een nieuw pad */
  }
  return nieuw;
}

function standVan(f: PadFormulier): Stand | null {
  if (typeof window === "undefined" || isRobot()) return null;
  let s = standen.get(f);
  if (!s) {
    s = { merkje: merkjeVan(f), bron: "direct", reel: "", plek: "", gezien: false, stap: 0, totaal: 0, vragen: [], velden: new Set(), fouten: new Set(), verstuurd: false, cta: false, video: null, na_s: null, vuil: false, timer: null };
    standen.set(f, s);
  }
  if (!luistert) {
    luistert = true;
    const opWeg = () => standen.forEach((st, naam) => st.vuil && stuur(naam, true));
    window.addEventListener("pagehide", opWeg);
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && opWeg());
  }
  return s;
}

function stuur(f: PadFormulier, viaBaken = false) {
  const s = standen.get(f);
  if (!s) return;
  if (s.timer !== null) window.clearTimeout(s.timer);
  s.timer = null;
  s.vuil = false;
  let ad = "";
  let campagne = "";
  try {
    const h = leesHerkomst();
    ad = h.utm_content;
    campagne = h.utm_campaign;
  } catch {
    /* geen herkomst: dan zonder advertentie */
  }
  const body = JSON.stringify({
    id: s.merkje.id,
    dag: s.merkje.dag,
    formulier: f,
    bron: s.bron,
    reel: s.reel,
    ...(s.plek ? { plek: s.plek } : {}),
    apparaat: apparaat(),
    ad,
    campagne,
    gezien: s.gezien,
    stap: s.stap,
    totaal: s.totaal,
    vragen: s.vragen,
    velden: Array.from(s.velden),
    fouten: Array.from(s.fouten),
    verstuurd: s.verstuurd,
    cta: s.cta,
    video: s.video,
    na_s: s.na_s,
  });
  try {
    if (viaBaken && navigator.sendBeacon && navigator.sendBeacon(URL_PAD, new Blob([body], { type: "application/json" }))) return;
    void fetch(URL_PAD, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* meten mag nooit iets breken */
  }
}

/** Wat er op het pad bijkomt. Alles is "verste punt": een stap terug of een leeggemaakt veld telt niet af. */
export interface PadStap {
  bron?: string;
  reel?: string;
  /** Het formulier staat op een andere pagina dan zijn eigen (bv. het hubformulier op "prompt-brein"). */
  plek?: string;
  /** Het formulier kwam in beeld. */
  gezien?: boolean;
  /** De vraag die nu getoond wordt (1 = de eerste) en hoeveel vragen er zijn. */
  stap?: number;
  totaal?: number;
  /** De korte namen van de vragen in volgorde ("rol", "grootte", …), zodat Tuesday elke stap bij naam kan noemen. */
  vragen?: string[];
  /** Een veld van de laatste stap dat ingevuld werd (alleen de naam van het veld). */
  veld?: string;
  /** De velden die bij een poging tot versturen niet klopten (alleen de namen). */
  fouten?: string[];
  verstuurd?: boolean;
  /** Er werd op een knop naar het formulier getikt. */
  cta?: boolean;
  /** Tot hoeveel procent de video in dit bezoek bekeken werd (null = niet gekeken). */
  video?: number | null;
}

/** Wat een meeluisterende pagina van het pad te weten krijgt: alleen de stand, geen antwoorden. */
export interface PadStand {
  gezien: boolean;
  stap: number;
  verstuurd: boolean;
}

const luisteraars = new Map<PadFormulier, Set<(s: PadStand) => void>>();

/**
 * Een pagina die het formulier toont, kan meeluisteren (de promptpagina telt zo "formulier gezien, gestart,
 * verstuurd" in haar eigen meting). Geeft de functie terug die het luisteren stopt.
 */
export function luisterPad(f: PadFormulier, fn: (s: PadStand) => void): () => void {
  const set = luisteraars.get(f) ?? new Set();
  luisteraars.set(f, set);
  set.add(fn);
  return () => void set.delete(fn);
}

function meldLuisteraars(f: PadFormulier, s: Stand) {
  luisteraars.get(f)?.forEach((fn) => {
    try {
      fn({ gezien: s.gezien, stap: s.stap, verstuurd: s.verstuurd });
    } catch {
      /* een luisteraar mag het pad niet breken */
    }
  });
}

const isVeld = (v: string): v is PadVeld => (PAD_VELDEN as readonly string[]).includes(v);

/** Werkt het pad van dit formulier bij en stuurt het kort daarna (meteen bij versturen). */
export function meldPad(f: PadFormulier, wat: PadStap) {
  try {
    const s = standVan(f);
    if (!s) return;
    if (wat.bron) s.bron = wat.bron;
    if (wat.reel) s.reel = wat.reel;
    if (wat.plek) s.plek = wat.plek;
    if (wat.gezien) s.gezien = true;
    if (wat.vragen?.length) {
      s.vragen = wat.vragen.slice(0, 12);
      s.totaal = s.vragen.length;
    }
    if (wat.totaal && wat.totaal > 0) s.totaal = Math.min(12, Math.round(wat.totaal));
    if (wat.stap && wat.stap > s.stap) s.stap = Math.min(12, Math.round(wat.stap));
    if (wat.veld && isVeld(wat.veld)) s.velden.add(wat.veld);
    wat.fouten?.filter(isVeld).forEach((v) => s.fouten.add(v));
    if (wat.cta) s.cta = true;
    if (typeof wat.video === "number" && Number.isFinite(wat.video)) s.video = Math.max(s.video ?? 0, Math.min(100, Math.max(0, Math.round(wat.video))));
    if (wat.verstuurd && !s.verstuurd) {
      s.verstuurd = true;
      s.na_s = Math.max(0, Math.round((Date.now() - s.merkje.t0) / 1000));
    }
    s.vuil = true;
    meldLuisteraars(f, s);
    if (wat.verstuurd) {
      stuur(f);
      return;
    }
    if (s.timer === null) s.timer = window.setTimeout(() => stuur(f), WACHT_MS);
  } catch {
    /* meten mag nooit iets breken */
  }
}

/**
 * Voor `onBlur` op het formulier: verlaat iemand een ingevuld veld van de laatste stap, dan noteren we
 * de naam van dat veld (het id van het veld eindigt op -naam, -email, -telefoon of -website).
 */
export function padVeldVerlaten(f: PadFormulier, doel: EventTarget | null) {
  const el = doel as HTMLInputElement | null;
  if (!el || el.tagName !== "INPUT" || !el.value?.trim()) return;
  const veld = el.id.split("-").pop() ?? "";
  if (isVeld(veld)) meldPad(f, { veld });
}

/** Zet `gezien` zodra de helft van het formulier in beeld is. Geeft de opruimfunctie terug (voor useEffect). */
export function padInBeeld(f: PadFormulier, el: Element | null, wat: PadStap): () => void {
  if (!el || typeof IntersectionObserver === "undefined") return () => undefined;
  const kijker = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      kijker.disconnect();
      meldPad(f, { ...wat, gezien: true });
    },
    { threshold: 0.5 }
  );
  kijker.observe(el);
  return () => kijker.disconnect();
}
