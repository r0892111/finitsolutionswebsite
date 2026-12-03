/**
 * Eigen, anonieme kijkmeting van de VSL (wens Alex, 20/11). Geen cookie, geen
 * localStorage: per kijkbeurt een willekeurig id dat alleen in het geheugen van
 * deze pagina leeft. Om de ±5 s, bij pauze, op het einde en bij het verlaten van
 * de pagina gaat er een hartslag naar /api/vsl-meting.
 *
 * Het formulier leest hier hoe ver de kijker kwam ("VSL bekeken tot 63 %") en
 * stuurt het id mee; contact-submit zet dan "formulier verstuurd" op de kijkbeurt.
 *
 * Sinds 2/12 staat het verste procent (alleen dat getal, geen id) ook in sessionStorage,
 * per video. Anders stond er "0 %" bij een lead die wel keek maar wiens pagina herlaadde
 * vóór het versturen: taal wisselen, even weg en terug, een in-app browser die herlaadt.
 */
import { VSL } from "./video";

const URL_METING = "/api/vsl-meting";
const ELKE_MS = 5000;

interface Kijkbeurt {
  id: string;
  /** Welke video (VSL.id van de hub, of die van /cursus/). */
  video: string;
  /** Dag waarop de kijkbeurt begon (UTC), deel van de sleutel in de opslag. */
  dag: string;
  start: number;
  verste: number;
  duur: number | null;
  hervat: boolean;
  kwaliteit: string;
  bron: string;
  reel: string;
  apparaat: "gsm" | "desktop";
  laatstVerstuurd: number;
  verstuurdTot: number;
}

let huidige: Kijkbeurt | null = null;
// Verste plek in procent over het hele bezoek (ook als iemand opnieuw begon).
let bezoekProcent: number | null = null;
let luistert = false;

const sleutelProcent = (video: string) => `finit_hub_vsl_procent:${video}`;
// Wat er in dit paginabezoek al weggeschreven is, zodat we niet bij elke tijdsupdate lezen.
const geschreven = new Map<string, number>();

function bewaardProcent(video: string): number | null {
  try {
    const n = parseInt(window.sessionStorage.getItem(sleutelProcent(video)) ?? "", 10);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
  } catch {
    return null; // geen opslag (privévenster, geblokkeerd)
  }
}

function bewaarProcent(video: string, procent: number) {
  const al = geschreven.get(video) ?? bewaardProcent(video) ?? -1;
  geschreven.set(video, Math.max(al, procent));
  if (procent <= al) return;
  try {
    window.sessionStorage.setItem(sleutelProcent(video), String(procent));
  } catch {
    /* geen opslag: dan geldt alleen het geheugen */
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

function stuur(viaBaken = false) {
  const k = huidige;
  if (!k) return;
  k.laatstVerstuurd = Date.now();
  k.verstuurdTot = k.verste;
  const body = JSON.stringify({
    id: k.id,
    dag: k.dag,
    video: k.video,
    start: k.start,
    verste: k.verste,
    duur: k.duur,
    bron: k.bron,
    reel: k.reel,
    apparaat: k.apparaat,
    kwaliteit: k.kwaliteit,
    hervat: k.hervat,
  });
  try {
    if (viaBaken && navigator.sendBeacon) {
      navigator.sendBeacon(URL_METING, new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch(URL_METING, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* meten mag nooit iets breken */
  }
}

function opWeg() {
  if (huidige && huidige.verste > huidige.verstuurdTot) stuur(true);
}

/** Een nieuwe kijkbeurt: bij afspelen vanaf het begin, verder kijken of opnieuw beginnen. */
export function startKijkbeurt(o: { start: number; hervat: boolean; bron: string; reel: string; kwaliteit: string; video?: string }) {
  if (huidige && huidige.verste > huidige.verstuurdTot) stuur();
  huidige = {
    id: nieuwId(),
    video: o.video ?? VSL.id,
    dag: new Date().toISOString().slice(0, 10),
    start: Math.max(0, o.start),
    verste: Math.max(0, o.start),
    duur: null,
    hervat: o.hervat,
    kwaliteit: o.kwaliteit,
    bron: o.bron,
    reel: o.reel,
    apparaat: apparaat(),
    laatstVerstuurd: 0,
    verstuurdTot: -1,
  };
  if (!luistert) {
    luistert = true;
    window.addEventListener("pagehide", opWeg);
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && opWeg());
  }
  stuur();
}

/** Bij elke tijdsupdate van de video. Stuurt zelf om de ±5 s. */
export function meetTijd(seconde: number, duur: number, kwaliteit: string) {
  const k = huidige;
  if (!k || !Number.isFinite(duur) || duur <= 0) return;
  k.duur = Math.round(duur * 10) / 10;
  k.verste = Math.min(k.duur, Math.max(k.verste, Math.round(seconde * 10) / 10));
  k.kwaliteit = kwaliteit;
  const procent = Math.min(100, Math.round((100 * k.verste) / k.duur));
  bezoekProcent = Math.max(bezoekProcent ?? 0, procent);
  bewaarProcent(k.video, procent);
  if (Date.now() - k.laatstVerstuurd >= ELKE_MS) stuur();
}

/** Bij pauze en op het einde: meteen versturen. */
export function stuurKijkbeurt() {
  if (huidige && huidige.verste > huidige.verstuurdTot) stuur();
}

/**
 * Hoe ver deze kijker kwam in dit bezoek, in procent (null = niet gekeken). Met `video` telt
 * ook wat er vóór een herlading van de pagina in dit tabblad bekeken werd.
 */
export function kijkProcent(video?: string): number | null {
  const bewaard = video ? bewaardProcent(video) : null;
  return bewaard === null ? bezoekProcent : Math.max(bezoekProcent ?? 0, bewaard);
}

/** Wat het formulier meestuurt: welke kijkbeurt, en hoe ver (null = niet gekeken). */
export function kijkbeurtVoorFormulier(): { id: string; dag: string; procent: number } | null {
  const k = huidige;
  if (!k) return null;
  stuurKijkbeurt();
  return { id: k.id, dag: k.dag, procent: kijkProcent() ?? 0 };
}

let bezoekGemeld = false;

/**
 * Eén anoniem merkje per bezoek aan de hub (sinds 3/12), via /api/hub-bezoek. Geen cookie en geen
 * opslag: zo tellen we ook de bezoekers uit een advertentie die de cookiebanner negeren of
 * weigeren. Alleen kanaal, reel, gsm/desktop, taal en de advertentie uit de link (utm_content,
 * utm_campaign); het id is willekeurig en eenmalig.
 */
export function meldBezoek(o: { bron: string; reel: string; taal: "nl" | "en"; ad?: string; campagne?: string }) {
  if (bezoekGemeld) return;
  bezoekGemeld = true;
  const body = JSON.stringify({
    id: nieuwId(),
    dag: new Date().toISOString().slice(0, 10),
    bron: o.bron,
    reel: o.reel,
    apparaat: apparaat(),
    taal: o.taal,
    ad: o.ad ?? "",
    campagne: o.campagne ?? "",
  });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon("/api/hub-bezoek", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/hub-bezoek", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* meten mag nooit iets breken */
  }
}
