"use client";

/**
 * De eindejaarspagina (finitsolutions.be/eindejaar/): de landingspagina van de eindejaarsadvertentie
 * ("Heb je nog budget over voor 2026?", Alex 24/12/2026).
 *
 * EXACT de opbouw van de hub (components/hub/hub-pagina.tsx), met dezelfde onderdelen en lettergroottes
 * (Alex 24/12: "exact dezelfde structuur als de hub, maar in de nieuwe stijl; wel zelfde lettergroottes"):
 * strook, kop/haak/tekst, de VSL van de hub (Alex: "We zullen de VSL wel behouden"), knop, het stapformulier,
 * voor wie wel en niet, de veelgestelde vragen. Enkel de taalknop valt weg (er is geen Engelse versie).
 *
 * Kleuren: de brandingkit van B Content (tokens in ./eindejaar.css, klasse .hub-kit). De gedeelde onderdelen
 * van de hub (formulier, speler, vragen) blijven ongewijzigd; .hub-kit kleurt ze enkel op deze pagina om.
 *
 * Meting: het formulier stuurt dezelfde aanvraag als de hub (/api/contact-submit, veld `hub`), met deze
 * pagina als "Pagina" in Tuesday. Het anonieme bezoekmerkje van de hub (meldBezoek) staat hier bewust uit,
 * zodat de bezoekcijfers van de hub zuiver blijven. De kijkmeting van de video telt mee bij de VSL (v4).
 *
 * Alle tekst staat in ./copy.ts.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import Image from "next/image";
import lokaleLijst from "@/content/resources.json";
import { Onder } from "@/components/home/ui";
import { TwijfelsLijst } from "@/components/hub/twijfels-lijst";
import { pushEvent } from "@/lib/analytics";
import { leesHerkomst } from "@/lib/herkomst";
import { leesLijst } from "@/lib/resources";
import { vast, vetStukken } from "@/components/hub/copy";
import { HubTekstContext } from "@/components/hub/taal";
import { StapFormulier } from "@/components/hub/stap-formulier";
import { VSL } from "@/components/hub/video";
import { VslSpeler } from "@/components/hub/vsl-speler";
import { EJ } from "./copy";
import { meldPad } from "@/lib/formulier-pad";

const REELS = new Set(leesLijst(lokaleLijst).map((r) => r.reel?.toUpperCase()).filter(Boolean));
const ACCENT = "text-[#73242F]";
const KOP = "hp-display hub-sectietitel text-balance text-center font-bold text-[#211915]";
/** Elke zin op een eigen regel, zonder los woordje op het einde (Alex 25/11). */
function zinnen(tekst: string) {
  return tekst.split(/(?<=[.?!…])\s+/).map((zin, i) => (
    <span key={i} className="block">
      {vast(zin)}
    </span>
  ));
}

const INTRO = "hub-intro mx-auto text-balance text-center text-[#48403C]";

interface Herkomst {
  bron: string;
  reel: string;
  pad: string;
}

const PAD = "/eindejaar/";

export function EindejaarPagina() {
  const T = EJ;
  const taal = "nl";
  const [herkomst, setHerkomst] = useState<Herkomst>({ bron: "direct", reel: "", pad: PAD });

  // Herkomst uit de URL, één keer bij het openen. Oude links naar de resources gaan naar Gratis materiaal.
  useEffect(() => {
    // De eerste bron en reel van dit bezoek (lib/herkomst.ts): wie eerst rondklikt en dan zonder
    // ?bron= of utm's terugkomt, blijft aan het juiste kanaal gekoppeld (o.a. voor Tuesday).
    const { bron, reel } = leesHerkomst();
    const h: Herkomst = { bron, reel, pad: window.location.pathname };
    setHerkomst(h);
    pushEvent("hub_view", { bron: h.bron, plek: "eindejaar", ...(h.reel ? { reel: h.reel } : {}) });
    // Oude ankers van vóór 20/11 (#karel, #laten, #keuze) gaan naar het formulier.
    const hash = window.location.hash;
    const doel = ["#gesprek", "#karel", "#laten", "#keuze"].includes(hash) ? "gesprek" : "";
    if (!doel) return;
    // De browser zet de pagina na het laden terug op de oude plek (scroll restoration).
    // Daarom: dat uitzetten, meteen springen (niet zacht) en het een paar keer nakijken.
    try {
      history.scrollRestoration = "manual";
    } catch {
      /* oudere browser */
    }
    const timers: number[] = [];
    const spring = (poging: number) => {
      const el = document.getElementById(doel);
      if (!el) return;
      if (Math.abs(el.getBoundingClientRect().top) > 24) el.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "start" });
      if (poging < 5) timers.push(window.setTimeout(() => spring(poging + 1), 150 * poging));
    };
    timers.push(window.setTimeout(() => spring(1), 0));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  const meta = useMemo(
    () => ({ bron: herkomst.bron, plek: "eindejaar", ...(herkomst.reel ? { reel: herkomst.reel } : {}) }),
    [herkomst]
  );
  const zoek = `?bron=${herkomst.bron}${herkomst.reel ? `&reel=${herkomst.reel}` : ""}`;
  // Komt als "Pagina" in de mail en op monday, zodat we zien waar de lead vandaan komt.
  const formBron = `https://finitsolutions.be${herkomst.pad}${zoek}`;
  const strook = herkomst.reel && REELS.has(herkomst.reel) ? T.strookUitPost : T.strook;

  const naarFormulier = useCallback(
    (via: string) => {
      // Het formulier in het midden van het scherm (wens Alex 20/11). Is het hoger dan het
      // scherm (gsm), dan de bovenkant in beeld met wat ruimte erboven.
      const kaart = document.querySelector<HTMLElement>("#gesprek .hp-card") ?? document.getElementById("gesprek");
      if (kaart) {
        const r = kaart.getBoundingClientRect();
        const ruimte = 24;
        const past = r.height + 2 * ruimte <= window.innerHeight;
        const top = window.scrollY + r.top - (past ? (window.innerHeight - r.height) / 2 : ruimte);
        const zacht = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: Math.max(0, top), behavior: zacht ? "smooth" : "auto" });
      }
      pushEvent("hub_menu", { ...meta, doel: "gesprek", via });
      meldPad("hub", { bron: meta.bron, reel: meta.reel, cta: true });
    },
    [meta]
  );

  return (
    <HubTekstContext.Provider value={T}>
    <main lang={taal} className="hub-ritme hp-stippen min-h-screen bg-[#F9F3EE] text-[#48403C]">
      {/* 1. De strook naar de pagina Gratis materiaal */}
      <a
        href={`/gratis-materiaal/${zoek}`}
        onClick={() => pushEvent("hub_menu", { ...meta, doel: "gratis-materiaal" })}
        className="group flex items-center justify-center gap-x-1.5 bg-[#211915] px-4 py-2.5 text-center text-[0.875rem] leading-[1.4] text-white/90 sm:text-[0.9375rem]"
      >
        <span>
          {strook.tekst}{" "}
          <span className="whitespace-nowrap font-semibold text-white underline decoration-white/40 underline-offset-4 transition group-hover:decoration-white">
            {strook.link}
            <ArrowRight className="ml-1 inline h-3.5 w-3.5 align-[-0.125em] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </span>
      </a>

      {/* 2. Kop, haak, lopende tekst, zin naar de video, video, knop */}
      <section className="hub-hero hub-hero-vsl">
        <div className="hub-wrap text-center">
          <a href={T.taal.home} className="hub-logo mx-auto flex w-fit" aria-label={T.taal.logo}>
            <Image src="/eindejaar/finit-logo.svg" alt="Finit Solutions" width={257} height={105} className="h-12 w-auto sm:h-16" priority unoptimized />
          </a>

          <h1 className="hp-display hub-titel mx-auto text-balance font-bold text-[#211915]">
            {T.kop.voor}{" "}
            <span className={ACCENT}>
              <Onder>{T.kop.accent}</Onder>
            </span>{" "}
            {T.kop.na}
          </h1>

          <p className="hub-haak text-balance">{vast(T.haak)}</p>

          {/* Desktop: één alinea, twee even lange regels. Gsm: elk stuk op een eigen regel. */}
          <p className="hub-lead">
            {T.sub.map((deel, r) => (
              <span key={r} className="hub-lead-deel">
                {vetStukken(vast(deel)).map((s, i) => (s.vet ? <strong key={i} className="font-semibold text-[#211915]">{s.tekst}</strong> : <span key={i}>{s.tekst}</span>))}
                {r < T.sub.length - 1 ? " " : null}
              </span>
            ))}
          </p>

          <p className="hub-naar-video text-balance">{vast(T.naarVideo)}</p>

          <div className="hub-video mx-auto">
            <VslSpeler meta={meta} video={VSL} tekst={T.speler} onNaarFormulier={() => naarFormulier("einde_video")} />
          </div>

          <div className="hub-steun">
            <p className="hub-steun-label">{T.steun.label}</p>
            <ul className="hub-steun-logos">
              {T.steun.logos.map((l) => (
                <li key={l.id}>
                  <Image src={l.src} alt={l.alt} width={l.breed} height={l.hoog} className={`hub-steun-logo hub-steun-logo--${l.id}`} />
                </li>
              ))}
            </ul>
          </div>

          <p className="hub-onder-video">
            {T.onderVideo.map((zin) => (
              <span key={zin} className="block">
                {vast(zin)}
              </span>
            ))}
          </p>

          <button
            type="button"
            onClick={() => naarFormulier("knop_onder_video")}
            className="hp-btn hp-btn--primary hub-knop"
          >
            {T.knop}
            <ArrowRight aria-hidden="true" />
          </button>
          <p className="hub-noot text-[#736C67]">{vast(T.knopNoot)}</p>
        </div>
      </section>

      {/* 3. Het formulier, meteen onder de video */}
      <section id="gesprek" className="scroll-mt-4 pb-[var(--hub-r5)]" aria-labelledby="gesprek-titel">
        <div className="hub-form-wrap">
          <StapFormulier bron={formBron} meta={meta} kopId="gesprek-titel" />
          <div className="hub-naar-website-wrap text-center">
            <a
              href={T.naarWebsite.href}
              onClick={() => pushEvent("hub_klik", { ...meta, keuze: "website_aanpak" })}
              className="hub-naar-website inline-flex items-center rounded-full border border-[#211915]/20 bg-white font-semibold text-[#211915] transition-colors hover:bg-[#F1EBE6]"
            >
              {/* Op gsm bewust twee regels: de vraag, dan de rest. */}
              <span>
                {T.naarWebsite.vraag} <br className="sm:hidden" />
                {T.naarWebsite.tekst}
              </span>
              <ArrowRight aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* 4. Voor wie wel en niet (Alex 25/11): twee kaarten naast elkaar, groen en rood. */}
      <section id="voor-wie" className="scroll-mt-4 pb-[var(--hub-r5)]">
        <div className="hub-wrap">
          <h2 className={KOP}>
            {T.voorWie.titel.voor} <Onder>{T.voorWie.titel.accent}</Onder>
          </h2>

          <div className="hub-wie-raster">
            {(["wel", "niet"] as const).map((soort) => {
              const blok = T.voorWie[soort];
              const Icoon = soort === "wel" ? Check : X;
              return (
                <div key={soort} className={`hub-wie-kaart hub-wie-kaart--${soort}`}>
                  <h3 className="hub-wie-titel">
                    <span className="hub-wie-icoon" aria-hidden="true">
                      <Icoon strokeWidth={3} />
                    </span>
                    {blok.titel}
                  </h3>
                  <ul className="hub-wie-lijst">
                    {blok.items.map((item) => (
                      <li key={item}>
                        <span className="hub-wie-icoon hub-wie-icoon--klein" aria-hidden="true">
                          <Icoon strokeWidth={3} />
                        </span>
                        <span>{vast(item)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Veelgestelde vragen: allemaal zichtbaar, in één kaart zoals op de homepage (Amina 26/11). */}
      <section id="twijfels" className="hp-stippen scroll-mt-4 bg-[#F1EBE6] py-[var(--hub-r5)]">
        <div className="hub-faq-wrap">
          <h2 className={KOP}>
            {T.twijfels.titel.voor} <Onder>{T.twijfels.titel.accent}</Onder>
          </h2>
          <p className={INTRO}>{zinnen(T.twijfels.intro)}</p>

          <TwijfelsLijst lijst={T.twijfels.lijst} kaart />

          <div className="hub-slot-cta text-center">
            <button type="button" onClick={() => naarFormulier("na_twijfels")} className="hp-btn hp-btn--primary hub-knop">
              {T.knop}
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#DFD9D4] px-4 py-[var(--hub-r4)] text-center text-[0.875rem] text-[#736C67] sm:px-8">
        Finit Solutions · <a href={T.taal.home} className="hp-link">finitsolutions.be</a> ·{" "}
        <a href="/privacy/" className="hp-link">{T.footer.privacy}</a> ·{" "}
        <a href={`/vacatures/${zoek}&via=eindejaar`} className="hp-link">
          {T.footer.vacatures}
        </a>
      </footer>
    </main>
    </HubTekstContext.Provider>
  );
}
