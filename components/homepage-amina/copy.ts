/**
 * De vorm van alle tekst op de homepage (branch homepage-amina, 25/11/2026).
 *
 * De tekst zelf staat in ./copy.nl.ts (standaard, finitsolutions.be/) en
 * ./copy.en.ts (finitsolutions.be/en/). Bron: de tab "Hub copy" van Amina in de
 * Google Doc "Upwork scripts" (stand 25/11/2026, na de comments van Alex: de secties
 * 2, 3 en 4 zijn door Amina ingekort en de stappen staan in de juiste volgorde). Het Engels is haar tekst; het
 * Nederlands is de vertaling in de stem van Alex (stemprofiel §13).
 *
 * Regel (Alex, 25/11): alleen de copy van Amina, zoals zij ze bedoelde. Niets
 * erbij schrijven: geen bijschriften, geen tussenkopjes, geen voorbeelden.
 * Wat er wel staat en niet van haar komt, is wat een pagina technisch nodig
 * heeft: de labels van het menu en de footer, de foutmeldingen en de bevestiging
 * van het formulier, de alt-tekst van de foto en de titel voor Google.
 *
 * Tekst aanpassen = alleen copy.nl.ts en copy.en.ts. De pagina volgt vanzelf.
 */

import type { BreinPagina } from "@/components/home/copy";

export type Taal = "nl" | "en";

export interface Getuigenis {
  quote: string;
  naam: string;
  bedrijf: string;
}

export interface Copy {
  meta: { titel: string; beschrijving: string };
  nav: {
    links: { id: string; label: string }[];
    /** De aparte pagina "Over ons" (wens Alex 25/11). */
    overOns: string;
    /** Naar de videopagina /hub/ (wens Alex 26/11). */
    brein: string;
    cta: string;
    menuOpenen: string;
    menuSluiten: string;
    taalLabel: string;
  };
  hero: {
    voorWie: string;
    h1: string;
    /** De laatste woorden van de h1: die krijgen de amberkleurige streep van de huisstijl. */
    h1Streep: string;
    h1Vervolg: string;
    sub: string;
    knop: string;
    tweedeLink: string;
    punten: string[];
    ondersteund: string;
  };
  /**
   * De breinvisualisatie rechts in de hero en de foto eronder, zoals op de vorige homepage
   * (Alex, 26/11: terug naar hoe het was, met de nieuwe copy). Niet uit de copy van Amina.
   * `labels` en `info` zijn alleen nodig voor het Engels; het Nederlands staat in components/home/copy.ts.
   */
  brein3d: { aria: string; labels?: Record<string, string>; info?: Record<string, BreinPagina> };
  foto: { statement: string; alt: string };
  herken: {
    kicker: string;
    h2: string;
    vraag: string;
    /** Alleen de vier titels (Alex, 26/11: met de tekstjes eronder werd het te lang). De tekstjes staan nog in het document van Amina. */
    punten: string[];
    slot: string;
    knop: string;
    kleineLink: string;
  };
  brein: {
    h2: string;
    sub: string;
    alineas: string[];
    verander: { titel: string; tekst: string }[];
    slot: string;
    knop: string;
  };
  werkwijze: {
    h2: string;
    sub: string;
    /** Het woord voor het pilletje op elke kaart: "Stap 1", "Stap 2". */
    stap: string;
    stappen: { titel: string; tekst: string }[];
    /** Verwijzing naar de uitlegvideo op /hub/, onder de stappen (Alex en Amina, 26/11). */
    video: { titel: string; tekst: string; knop: string };
    knop: string;
  };
  waarom: {
    h2: string;
    sub: string;
    intro: string;
    punten: { titel: string; tekst: string }[];
  };
  bouwen: {
    h2: string;
    sub: string;
    intro: string;
    praktijk: string;
    /** Wat we voor de klant doen. Geen stand van het project: dat hoort niet op een verkoopsite (Alex, 25/11). */
    cases: { sector: string; tekst: string }[];
    /** De logo's zelf staan in home-pagina.tsx (TOOLS): alleen beeld, geen namen ernaast (Alex, 25/11). */
    toolsTitel: string;
    toolsRest: string;
  };
  team: {
    h2: string;
    sub: string;
    intro: string;
    mensen: { naam: string; rol: string; tekst: string }[];
    bel: string;
    belUren: string;
    fotoAlt: string;
  };
  bewijs: {
    h2: string;
    sub: string;
    getuigenissenTitel: string;
    /** Leeg zolang er geen echte getuigenissen zijn die bij het profiel passen. Niets verzinnen. */
    getuigenissen: Getuigenis[];
    ondersteund: string;
    knop: string;
  };
  faq: {
    h2: string;
    sub: string;
    items: { q: string; a: string }[];
    knop: string;
  };
  voorWie: {
    h2: string;
    /** Woordelijk de kaarten van de hub (Alex, 25/11): eerst voor wie wel (groen), dan voor wie niet (rood). */
    wel: { titel: string; items: string[] };
    niet: { titel: string; items: string[] };
  };
  slot: {
    h2: string;
    sub: string;
    kort: string;
    tekst: string;
    formulier: {
      naam: string;
      email: string;
      telefoon: string;
      website: string;
      bericht: string;
      knop: string;
      bezig: string;
      /** Onder de knop als het versturen langer dan 6 s duurt. */
      traag: string;
      bedankt: string;
      bedanktSub: string;
      fout: string;
      /** Geen antwoord binnen 25 s: misschien toch aangekomen; opnieuw proberen maakt geen tweede aanvraag. */
      timeout: string;
      opnieuw: string;
      /** Er vertrok in dit tabblad al een aanvraag (lib/aanvraag-verstuurd.ts). */
      alOntvangen: { titel: string; sub: string; toch: string };
    };
  };
  overOns: { metaTitel: string; metaBeschrijving: string };
  /**
   * De pagina "Gratis materiaal" (vraag van Amina, 26/11). Sinds 26/11 (Alex) eerst een
   * inschrijfscherm zoals bij een nieuwsbrief, in de stijl van de hub; na het inschrijven de
   * BREIN-prompt apart bovenaan en daaronder alle andere prompts en gidsen.
   */
  gratis: {
    nav: string;
    metaTitel: string;
    videoKnop: string;
    /** Het eerste scherm. Kop in drie stukken: het middelste krijgt het accent, zoals op de hub. */
    kop: { voor: string; accent: string; na: string };
    sub: string;
    kaart: {
      titel: string;
      tekst: string;
      voornaam: string;
      voornaamHint: string;
      email: string;
      knop: string;
    };
    /** Wat je krijgt, onder de kaart. */
    krijg: string[];
    /** Na het inschrijven. {naam} wordt ", Jan" (of niets als we de voornaam niet kennen). */
    open: { titel: string; intro: string; rest: string };
    brein: { label: string; titel: string; tekst: string; knop: string; pdf: string; cover: string };
  };
  footer: {
    /** De link naar de video op /hub. Alleen in het Nederlands: de hub is nog niet vertaald. */
    video?: string;
    links: { label: string; href: string }[];
    cookies: string;
    btw: string;
  };
  plakbalk: string;
}
