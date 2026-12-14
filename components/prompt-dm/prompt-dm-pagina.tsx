"use client";

/**
 * De promptpagina uit de Instagram-DM (finitsolutions.be/p/brein/), Alex 14/12: wie BREIN commentte,
 * krijgt in de DM deze pagina in plaats van de pdf op Google Drive. Zo weten we van welke reel iemand
 * komt en zien we wat er met de prompt gebeurt.
 *
 * Opbouw zoals de pdf, vormgeving van de hub (hp-klassen, zelfde kleuren, letters en knoppen):
 * 1. label en titel, en meteen de knop "Kopieer de prompt" (geen omweg, geen slot: het mag niet als
 *    een truc aanvoelen);
 * 2. "Zo werkt het" in drie stappen;
 * 3. de prompt zelf, volledig leesbaar, met een knop die onderaan het scherm meeloopt;
 * 4. de stap naar de video van de hub (dezelfde speler) en het formulier van de hub op de pagina zelf;
 * 5. meer gratis prompts.
 *
 * De link uit ManyChat: /p/brein/?bron=instagram&via=dm&reel=R041&mc=<contactnummer>. `bron`, `reel` en
 * `via` gaan naar de anonieme meting (lib/prompt-meting.ts) en met de aanvraag mee; `mc` enkel met de
 * aanvraag (lib/dm-contact.ts). Alle tekst staat in ./brein.ts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Copy, Download, Play } from "lucide-react";
import { Onder } from "@/components/home/ui";
import { pushEvent } from "@/lib/analytics";
import { leesHerkomst } from "@/lib/herkomst";
import { luisterPad, meldPad } from "@/lib/formulier-pad";
import { meldCta, meldFormulier, meldKopie, meldKopieMislukt, meldPdf, promptInBeeld, startPromptMeting, type KopieManier } from "@/lib/prompt-meting";
import { HUB, vast } from "@/components/hub/copy";
import { StapFormulier } from "@/components/hub/stap-formulier";
import { VSL } from "@/components/hub/video";
import { VslSpeler } from "@/components/hub/vsl-speler";
import { kijkProcent } from "@/components/hub/kijkmeting";
import { BREIN, BREIN_PROMPT } from "./brein";

/**
 * Dezelfde video als op de hub, onder een eigen naam in de kijkmeting: zo tellen deze kijkbeurten niet
 * mee bij de hub (Tuesday rekent enkel "v4", "v5", … tot de hub) en zijn ze apart te zien.
 */
const VIDEO = { ...VSL, id: `brein-${VSL.id}` };

interface Herkomst {
  bron: string;
  reel: string;
  via: string;
}

/** Oude manier, voor browsers of webviews (zoals in Instagram) zonder klembord-API. */
function kopieerViaTekstvak(tekst: string): boolean {
  const vak = document.createElement("textarea");
  vak.value = tekst;
  vak.setAttribute("readonly", "");
  vak.style.position = "fixed";
  vak.style.top = "0";
  vak.style.opacity = "0";
  // 16 px: anders zoomt de iPhone in op het vak.
  vak.style.fontSize = "16px";
  document.body.appendChild(vak);
  vak.select();
  vak.setSelectionRange(0, tekst.length);
  let gelukt = false;
  try {
    gelukt = document.execCommand("copy");
  } catch {
    gelukt = false;
  }
  document.body.removeChild(vak);
  return gelukt;
}

/** Zet de tekst op het klembord: eerst de gewone weg, dan de oude. */
async function kopieer(tekst: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(tekst);
      return true;
    }
  } catch {
    /* geweigerd (bv. in een webview): dan de oude manier */
  }
  return kopieerViaTekstvak(tekst);
}

type KopieStatus = "klaar" | "gekopieerd" | "fout";

/**
 * Hoeveel pixels de cookiebalk onderaan inneemt (0 = geen balk). De balk blijft zoals hij is; de meelopende
 * kopieerknop schuift erboven, anders zit de knop eronder verstopt tot iemand kiest.
 */
function useCookiebalkHoogte(): number {
  const [hoogte, setHoogte] = useState(0);
  useEffect(() => {
    const meet = () => {
      const balk = document.querySelector("[data-cookie-banner]");
      const top = balk?.getBoundingClientRect().top;
      setHoogte(top === undefined ? 0 : Math.max(0, Math.round(window.innerHeight - top)));
    };
    meet();
    const timer = window.setInterval(meet, 400);
    window.addEventListener("resize", meet);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", meet);
    };
  }, []);
  return hoogte;
}

export function PromptDmPagina() {
  const [herkomst, setHerkomst] = useState<Herkomst>({ bron: "direct", reel: "", via: "" });
  const [status, setStatus] = useState<KopieStatus>("klaar");
  const promptBlok = useRef<HTMLDivElement>(null);
  const promptEinde = useRef<HTMLSpanElement>(null);
  const promptTekst = useRef<HTMLParagraphElement>(null);
  const terugTimer = useRef<number | null>(null);
  const balkHoogte = useCookiebalkHoogte();

  // Herkomst uit de link, en de anonieme meting van dit bezoek (zonder contactnummer).
  useEffect(() => {
    const h = leesHerkomst();
    setHerkomst({ bron: h.bron, reel: h.reel, via: h.via });
    pushEvent("prompt_view", { prompt: BREIN.id, bron: h.bron, ...(h.reel ? { reel: h.reel } : {}), ...(h.via ? { via: h.via } : {}) });
    const stopMeting = startPromptMeting({ pagina: BREIN.id, videoProcent: () => kijkProcent() });
    const stopKijken = promptInBeeld(promptBlok.current, promptEinde.current);
    // Het formulier van de hub meldt zijn eigen pad; hier tellen we mee voor de rij van deze pagina.
    const stopLuisteren = luisterPad("hub", (s) => meldFormulier(s));
    return () => {
      stopLuisteren();
      stopKijken();
      stopMeting();
    };
  }, []);

  // Wie de tekst zelf selecteert en kopieert, telt ook.
  useEffect(() => {
    const opKopie = () => {
      const keuze = window.getSelection();
      const el = promptTekst.current;
      if (!keuze || keuze.isCollapsed || !el || !keuze.anchorNode || !el.contains(keuze.anchorNode)) return;
      meldKopie("selectie");
      pushEvent("prompt_kopieer", { prompt: BREIN.id, manier: "selectie" });
    };
    document.addEventListener("copy", opKopie);
    return () => document.removeEventListener("copy", opKopie);
  }, []);

  const meta = useMemo(() => ({ bron: herkomst.bron, ...(herkomst.reel ? { reel: herkomst.reel } : {}) }), [herkomst]);
  const zoek = `?bron=${herkomst.bron}${herkomst.via ? `&via=${herkomst.via}` : ""}${herkomst.reel ? `&reel=${herkomst.reel}` : ""}`;
  // Komt als "Pagina" in de mail, zodat we zien dat de aanvraag van de promptpagina komt. Zonder contactnummer.
  const formBron = `https://finitsolutions.be${BREIN.pad}${zoek}`;

  const opKopieer = useCallback(async (knop: Exclude<KopieManier, "selectie">) => {
    const gelukt = await kopieer(BREIN_PROMPT);
    if (terugTimer.current !== null) window.clearTimeout(terugTimer.current);
    if (!gelukt) {
      setStatus("fout");
      meldKopieMislukt();
      return;
    }
    setStatus("gekopieerd");
    meldKopie(knop);
    pushEvent("prompt_kopieer", { prompt: BREIN.id, manier: knop });
    terugTimer.current = window.setTimeout(() => setStatus("klaar"), 4000);
  }, []);

  const naar = useCallback(
    (id: "video" | "gesprek", via: string) => {
      const el = document.getElementById(id);
      const zacht = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el?.scrollIntoView({ behavior: zacht ? "smooth" : "auto", block: "start" });
      meldCta(id === "video" ? "video" : "formulier");
      pushEvent("prompt_cta", { prompt: BREIN.id, doel: id, via });
      if (id === "gesprek") meldPad("hub", { bron: meta.bron, reel: meta.reel, plek: `prompt-${BREIN.id}`, cta: true });
    },
    [meta]
  );

  const knopTekst = status === "gekopieerd" ? BREIN.gekopieerd : BREIN.kopieer;
  const KnopIcoon = status === "gekopieerd" ? Check : Copy;

  return (
    <main lang="nl" className="hub-ritme hp-stippen min-h-screen bg-white text-[#3D4766]">
      {/* 1. Label, titel en meteen de knop */}
      <section className="px-5 pb-[var(--hub-r4)] pt-6 sm:px-8 sm:pt-10">
        <div className="mx-auto max-w-[46rem]">
          <div className="flex items-center justify-between border-b border-[#E3E7EF] pb-4">
            <a href="/" aria-label={HUB.taal.logo} className="flex w-fit">
              <Image src="/Finit Logo Blue@4x.png" alt="Finit Solutions" width={424} height={120} className="h-6 w-auto sm:h-7" priority />
            </a>
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.16em] text-[#6C7590]">{BREIN.label}</p>
          </div>

          <h1 className="hp-display mt-7 text-balance text-center text-[2.125rem] font-bold leading-[1.08] text-[#1A2D63] sm:mt-10 sm:text-[3.25rem]">
            {BREIN.kop.voor}{" "}
            <span className="text-[#2F55C4]">
              <Onder>{BREIN.kop.accent}</Onder>
            </span>{" "}
            {BREIN.kop.na}
          </h1>
          <p className="mx-auto mt-4 max-w-[36rem] text-balance text-center text-[1.0625rem] leading-[1.5] text-[#3D4766] sm:text-[1.25rem]">{vast(BREIN.intro)}</p>

          <div className="mt-6 text-center sm:mt-8">
            <button type="button" onClick={() => opKopieer("boven")} className="hp-btn hp-btn--primary hub-knop" data-kopieer="boven">
              <KnopIcoon aria-hidden="true" />
              {knopTekst}
            </button>
            <p role="status" aria-live="polite" className={`mt-3 text-[0.9375rem] leading-[1.45] ${status === "fout" ? "text-red-700" : "text-[#6C7590]"}`}>
              {status === "gekopieerd" ? BREIN.naKopie : status === "fout" ? BREIN.kopieerFout : BREIN.leesEerst}
            </p>
          </div>

          {/* 2. Zo werkt het (uit de pdf) */}
          <div className="hp-card mt-8 px-5 py-5 sm:mt-10 sm:px-7 sm:py-6">
            <h2 className="hp-display hp-display-sm text-[1.25rem] font-semibold leading-[1.2] text-[#1A2D63] sm:text-[1.5rem]">{BREIN.stappen.titel}</h2>
            <ol className="mt-4 grid gap-3">
              {BREIN.stappen.lijst.map((stap, i) => (
                <li key={stap} className="flex items-start gap-3 text-[1rem] leading-[1.5] text-[#1A2D63] sm:text-[1.0625rem]">
                  <span className="mt-[0.05em] flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#E6ECF9] text-[0.875rem] font-semibold text-[#1A2D63]" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>{vast(stap)}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* 3. De prompt: volledig leesbaar, de knop loopt onderaan het scherm mee tot het einde van het blok. */}
          <div ref={promptBlok} id="prompt" className="hp-card mt-5 scroll-mt-4 sm:mt-6">
            <div className="px-5 pt-5 sm:px-7 sm:pt-6">
              <h2 className="hp-display hp-display-sm text-[1.25rem] font-semibold leading-[1.2] text-[#1A2D63] sm:text-[1.5rem]">
                {BREIN.prompt.titel} <span className="font-sans text-[0.875rem] font-normal tracking-normal text-[#6C7590]">· {BREIN.prompt.sub}</span>
              </h2>
            </div>
            <div className="px-3 pt-4 sm:px-5">
              <p
                ref={promptTekst}
                data-prompt
                className="select-text whitespace-pre-wrap break-words rounded-xl border border-[#E3E7EF] bg-[#F4F6FA] px-4 py-4 text-[0.9375rem] leading-[1.6] text-[#1A2D63] sm:px-6 sm:py-5 sm:text-[1rem]"
              >
                {BREIN_PROMPT}
                <span ref={promptEinde} aria-hidden="true" className="inline-block h-px w-px" />
              </p>
            </div>
            <div style={{ bottom: balkHoogte }} className="sticky z-10 rounded-b-[inherit] bg-gradient-to-t from-white via-white/95 to-white/0 px-3 pb-3 pt-6 sm:px-5 sm:pb-5">
              <button type="button" onClick={() => opKopieer("onder")} className="hp-btn hp-btn--primary hp-btn--lg w-full shadow-[0_10px_30px_-12px_rgba(26,45,99,0.55)]" data-kopieer="onder">
                <KnopIcoon className="h-4 w-4" aria-hidden="true" />
                {knopTekst}
              </button>
            </div>
          </div>

          <p className="mt-4 text-center text-[0.875rem] leading-[1.5] text-[#6C7590]">
            {BREIN.let}{" "}
            <span className="whitespace-nowrap">
              {BREIN.pdf.tekst}{" "}
              <a
                href={BREIN.pdf.href}
                download
                onClick={() => {
                  meldPdf();
                  pushEvent("prompt_pdf", { prompt: BREIN.id });
                }}
                className="hp-link inline-flex items-center gap-1"
                data-pdf
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {BREIN.pdf.link}
              </a>
            </span>
          </p>

          <div className="mt-7 text-center sm:mt-9">
            <button type="button" onClick={() => naar("video", "onder_prompt")} className="hp-btn hp-btn--secondary hp-btn--lg" data-cta="video">
              <Play className="h-4 w-4" aria-hidden="true" />
              {BREIN.video.knopNaarVideo}
            </button>
          </div>
        </div>
      </section>

      {/* 4. De stap naar de video en het formulier van de hub */}
      <section id="video" className="hp-stippen scroll-mt-4 bg-[#F5F7FB] px-5 py-[var(--hub-r5)] sm:px-8">
        <div className="mx-auto max-w-[60rem] text-center">
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.16em] text-[#4A5578]">{BREIN.video.kicker}</p>
          <h2 className="hp-display mx-auto mt-3 max-w-[40rem] text-balance text-[1.75rem] font-bold leading-[1.12] text-[#1A2D63] sm:text-[2.5rem]">
            {BREIN.video.titel.voor} <Onder>{BREIN.video.titel.accent}</Onder>
          </h2>
          <p className="mx-auto mt-3 max-w-[36rem] text-balance text-[1.0625rem] leading-[1.5] text-[#3D4766] sm:text-[1.25rem]">{vast(HUB.naarVideo)}</p>

          <div className="mx-auto mt-6 sm:mt-8">
            <VslSpeler meta={meta} video={VIDEO} tekst={HUB.speler} onNaarFormulier={() => naar("gesprek", "einde_video")} />
          </div>

          <button type="button" onClick={() => naar("gesprek", "knop_onder_video")} className="hp-btn hp-btn--primary hub-knop mt-7 sm:mt-9" data-cta="formulier">
            {HUB.knop}
            <ArrowRight aria-hidden="true" />
          </button>
          <p className="mx-auto mt-3 max-w-[36rem] text-balance text-[0.9375rem] leading-[1.45] text-[#6C7590] sm:text-[1.0625rem]">{vast(HUB.knopNoot)}</p>
        </div>
      </section>

      <section id="gesprek" className="scroll-mt-4 px-5 py-[var(--hub-r5)] sm:px-8" aria-labelledby="gesprek-titel">
        <div className="mx-auto max-w-[46rem]">
          <StapFormulier bron={formBron} meta={meta} kopId="gesprek-titel" plek={`prompt-${BREIN.id}`} />
        </div>
      </section>

      {/* 5. Meer prompts (uit de pdf) */}
      <section className="px-5 pb-[var(--hub-r5)] sm:px-8">
        <div className="hp-card mx-auto flex max-w-[46rem] flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-7 sm:py-6">
          <div>
            <h2 className="hp-display hp-display-sm text-[1.1875rem] font-semibold leading-[1.2] text-[#1A2D63] sm:text-[1.375rem]">{BREIN.meer.titel}</h2>
            <p className="mt-1.5 text-[0.9375rem] leading-[1.55] text-[#3D4766]">{vast(BREIN.meer.tekst)}</p>
          </div>
          <a
            href={`${BREIN.meer.href}${zoek}`}
            onClick={() => pushEvent("prompt_cta", { prompt: BREIN.id, doel: "gratis-materiaal", via: "meer_prompts" })}
            className="hp-btn hp-btn--secondary hp-btn--md flex-none"
          >
            {BREIN.meer.link}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      <footer className="border-t border-[#E3E7EF] px-4 py-[var(--hub-r4)] text-center text-[0.875rem] leading-[1.6] text-[#6C7590] sm:px-8">
        <p>
          {BREIN.vragen} <span className="whitespace-nowrap font-medium text-[#1A2D63]">{BREIN.afzender}</span>
        </p>
        <p className="mt-1">
          Finit Solutions · <a href="/" className="hp-link">finitsolutions.be</a> · <a href="/privacy/" className="hp-link">{HUB.footer.privacy}</a>
        </p>
      </footer>
    </main>
  );
}
