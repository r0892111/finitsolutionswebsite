/**
 * Opslag van de VSL-kijkmeting in Netlify Blobs (hoort bij de site zelf: geen
 * extra account, gratis, weg te halen door de store te wissen). Alleen voor de
 * Netlify-functies vsl-meting, vsl-cijfers en contact-submit.
 *
 * Store "hub-vsl-kijkbeurten", één sleutel per kijkbeurt: "JJJJ-MM-DD/<id>"
 * (de dag waarop de kijkbeurt begon, in UTC), zodat we per periode kunnen lijsten.
 * Een verstuurd formulier krijgt een eigen merkje "formulier/JJJJ-MM-DD/<id>"
 * (zo kan een late hartslag het nooit overschrijven). Elk bezoek aan de hub krijgt een
 * anoniem merkje "bezoek/JJJJ-MM-DD/<id>" (hub-bezoek, sinds 3/12), elk pad door een stapformulier
 * "pad/JJJJ-MM-DD/<id>" (formulier-pad, sinds 7/12), elk bezoek aan een promptpagina uit de DM
 * "prompt/JJJJ-MM-DD/<id>" (prompt-bezoek, sinds 14/12). De cijferpagina bewaart haar
 * samengetelde resultaat even onder "cache/…".
 *
 * Let op: "strong consistency" (altijd de verse waarde lezen) werkt alleen in
 * functies in de nieuwe vorm (export default). Alle functies die deze store
 * gebruiken, staan sinds 25/11 in die vorm.
 */
import { getStore } from "@netlify/blobs";

export const STORE = "hub-vsl-kijkbeurten";
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DAG = /^\d{4}-\d{2}-\d{2}$/;

/** Eén kijkbeurt zoals ze in de store staat. Geen IP, geen user-agent. */
export interface Kijkbeurt {
  video: string;
  start_s: number;
  max_s: number;
  duur_s: number | null;
  bron: string;
  reel: string | null;
  apparaat: "gsm" | "desktop";
  kwaliteit: string | null;
  hervat: boolean;
  /** Sinds 4/12: welke advertentie en campagne (uit de link), zodat testen (TEST-…) weg te laten zijn. */
  ad?: string | null;
  campagne?: string | null;
  /** Tijdstip van de eerste en de laatste hartslag (ISO). */
  start: string;
  laatst: string;
}

/** Eén bezoek aan de hub (hub-bezoek). Geen IP, geen user-agent, geen link. */
export interface Bezoek {
  bron: string;
  reel: string | null;
  apparaat: "gsm" | "desktop";
  taal: "nl" | "en";
  /** Welke advertentie (utm_content uit de link, bv. de adnaam die Meta invult), of null. */
  ad: string | null;
  /** Welke campagne (utm_campaign), of null. */
  campagne: string | null;
  /** Sinds 4/12: true = een mens met een teken van leven (scroll, tik of 5 s in beeld). Ontbreekt bij oudere rijen. */
  echt?: boolean;
  /** Tijdstip van het bezoek (ISO). */
  tijd: string;
}

/**
 * Het pad door een stapformulier (formulier-pad, sinds 7/12). Alleen tellers en namen van velden:
 * geen antwoorden, geen IP, geen user-agent.
 */
export interface Pad {
  formulier: "hub" | "cursus";
  bron: string;
  reel: string | null;
  /** Sinds 14/12, enkel als het formulier op een andere pagina staat dan zijn eigen: "prompt-brein". Ontbreekt op de hub zelf. */
  plek?: string;
  apparaat: "gsm" | "desktop";
  ad: string | null;
  campagne: string | null;
  /** Het formulier kwam in beeld. */
  gezien: boolean;
  /** De verste vraag die getoond werd (1 = de eerste; 0 = nog niets) en hoeveel vragen het formulier telt. */
  stap: number;
  totaal: number;
  /** De korte namen van de vragen in volgorde ("rol", "grootte", …). */
  vragen?: string[];
  /** Namen van de velden van de laatste stap die ingevuld werden, en die bij versturen niet klopten. */
  velden: string[];
  fouten: string[];
  verstuurd: boolean;
  /** Er werd op een knop naar het formulier getikt. */
  cta: boolean;
  /** Tot hoeveel procent de video in dit bezoek bekeken werd (null = niet gekeken). */
  video: number | null;
  /** Na hoeveel seconden (sinds het openen van de pagina) de aanvraag verstuurd werd. */
  na_s: number | null;
  tijd: string;
  laatst: string;
}

/**
 * Eén bezoek aan een promptpagina uit de Instagram-DM (prompt-bezoek, sinds 14/12). Alleen tellers:
 * geen tekst, geen IP, geen user-agent, en geen contactnummer (`mc` bestaat enkel met de schakelaar
 * PROMPT_MC_GEDRAG, die uit staat: zie lib/prompt-meting.ts).
 */
export interface PromptBezoek {
  /** Welke promptpagina: "brein". */
  pagina: string;
  bron: string;
  reel: string | null;
  /** De route uit de link: "dm", "bio", "pdf", of null. */
  via: string | null;
  apparaat: "gsm" | "desktop";
  /** De pagina stond open in de browser van Instagram of Facebook. */
  inapp: boolean;
  ad: string | null;
  campagne: string | null;
  /** Een mens met een teken van leven (scroll, tik of 5 s in beeld). */
  echt: boolean;
  /** Hoe ver er gescrold werd, in procent van de pagina (0-100). */
  scroll: number;
  /** Hoeveel seconden de pagina in beeld stond. */
  tijd_s: number;
  /** De prompt kwam in beeld; het einde van de prompt kwam in beeld. */
  prompt_gezien: boolean;
  prompt_einde: boolean;
  /** Hoe vaak de prompt gekopieerd werd, hoe de eerste keer (knop boven, knop onder, zelf geselecteerd) en na hoeveel seconden. */
  kopies: number;
  kopie_manier: "boven" | "onder" | "selectie" | null;
  kopie_na_s: number | null;
  /** Kopiëren met de knop lukte niet (de browser weigerde). */
  kopie_mislukt: boolean;
  pdf: boolean;
  /** De eerste knop waarop getikt werd: naar de video of naar het formulier; null = geen. */
  cta: "video" | "formulier" | null;
  video_gestart: boolean;
  /** Tot hoeveel procent de video bekeken werd (null = niet gestart). */
  video: number | null;
  form_gezien: boolean;
  /** De verste vraag van het formulier (0 = niets). */
  form_stap: number;
  form_verstuurd: boolean;
  /** De bezoeker ging weg uit het tabblad en kwam terug (bv. na het plakken van de prompt). */
  terug: boolean;
  /** Enkel met PROMPT_MC_GEDRAG=1 (staat uit): het contactnummer van ManyChat. */
  mc?: string;
  tijd: string;
  laatst: string;
}

/** Wat Tuesday per bezoek aan een promptpagina krijgt: de rij plus de dag, zonder id. */
export type PromptRij = PromptBezoek & { dag: string };

/** Wat Tuesday per pad krijgt: het pad plus de dag, zonder id. */
export type Padrij = Pad & { dag: string };

/** Wat de cijferpagina per bezoek krijgt: het bezoek plus de dag, zonder id. */
export type Bezoekrij = Bezoek & { dag: string };

/** Wat de cijferpagina krijgt: de kijkbeurt plus de dag en of er een formulier volgde, zonder id. */
export type Kijkrij = Kijkbeurt & { dag: string; formulier: boolean };

/** De store, in een functie in de nieuwe vorm (export default). */
export function kijkStore() {
  return getStore({ name: STORE, consistency: "strong" });
}

/** Nieuwe kijkbeurten mogen alleen op vandaag of gisteren (UTC) beginnen. */
export function dagMagNieuw(dag: string): boolean {
  if (!DAG.test(dag)) return false;
  const vandaag = new Date();
  const gisteren = new Date(vandaag.getTime() - 864e5);
  return dag === vandaag.toISOString().slice(0, 10) || dag === gisteren.toISOString().slice(0, 10);
}

/**
 * Na een verstuurd formulier (vanuit contact-submit en cursus-aanvraag, sinds 25/11 in de
 * nieuwe vorm): zet het merkje voor die kijkbeurt. Alleen schrijven, niets lezen.
 */
export async function markeerFormulier(id: string, dag: string): Promise<void> {
  if (!UUID.test(id) || !dagMagNieuw(dag)) return;
  await getStore({ name: STORE }).set(`formulier/${dag}/${id.toLowerCase()}`, new Date().toISOString());
}
