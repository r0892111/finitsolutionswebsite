"use client";

/**
 * Het contactformulier van de hub, vraag per vraag zoals bij Shadowboys:
 * streepjes bovenaan (één per vraag), een terug-knop, keuzes met A/B/C ervoor
 * (ook met het toetsenbord te kiezen). De makkelijke vragen eerst, de
 * gegevens op het einde.
 *
 * De verzending is die van het bestaande contactformulier
 * (components/home/vraag-formulier.tsx): dezelfde Netlify Function
 * /api/contact-submit, dezelfde velden (naam, email, telefoonnummer,
 * bedrijfswebsite, bericht, bron) en dezelfde honeypot. De antwoorden op de
 * keuzevragen gaan als tekst mee in `bericht`, dus aan de serverkant (monday
 * en de mail naar contact@) verandert niets.
 *
 * Sinds 10/12 (Alex en Luka, na de formuliermeting): vier vragen in plaats van vijf. De open vraag is
 * weg, "meeste tijd" laat meerdere antwoorden toe, en de laatste stap vraagt voornaam, telefoon en
 * website (geen e-mail meer: Luka vraagt het adres aan de telefoon). De server aanvaardt ook nog het
 * oude formaat van wie de pagina open had staan.
 *
 * Vroeger: laatste stap naam, e-mail, telefoon en website verplicht (Alex, 20/11 en
 * 25/11: vier verplichte velden op elk formulier, behalve dat van de gratis
 * resources). We controleren zelf (geen browserballonnen): bij versturen met een
 * fout staat de melding onder het veld en springt de cursor naar het eerste
 * foute veld. De server controleert naam, e-mail en telefoon opnieuw
 * (lib/contact-velden.ts); de website bewust niet, zodat wie de pagina nog
 * open had van voor de livegang zijn aanvraag niet kwijtraakt.
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { pushEvent } from "@/lib/analytics";
import { herkomstVelden } from "@/lib/herkomst";
import { telefoonOk, websiteOk } from "@/lib/contact-velden";
import { meldPad, padInBeeld, padVeldVerlaten } from "@/lib/formulier-pad";
import { kijkProcent, kijkbeurtVoorFormulier } from "./kijkmeting";
import { VSL } from "./video";
import { CONTACT_EMAIL } from "@/lib/finit-links";
import { HUB, vetStukken } from "./copy";
import { useHub } from "./taal";
import { useBescherming } from "@/components/formulier-bescherming";
import { BedanktVenster } from "@/components/bedankt-venster";
import { AlOntvangen, useAlVerstuurd, useTraag } from "@/components/al-ontvangen";
import { isTimeout, markeerVerstuurd } from "@/lib/aanvraag-verstuurd";

const SUBMIT_URL = "/api/contact-submit";
// Ruim boven wat de functie in het slechtste geval nodig heeft (Turnstile 3 s, Tuesday 5 s, mail en Telegram 4 s,
// een koude start): met 10 s zag een bezoeker soms "lukte niet" terwijl de aanvraag wel binnenkwam (Alex 19/12).
const TIMEOUT_MS = 25000;
const LETTERS = "ABCDEFGH";

const VELD =
  "w-full rounded-xl border border-[#1A2D63]/15 bg-white px-4 py-3 text-[1rem] text-[#1A2D63] placeholder:text-[#6C7590]/60 transition focus:border-[#1A2D63]/40 focus:outline-none focus:ring-2 focus:ring-[#1A2D63]/15";
const LABEL = "mb-1.5 block text-[0.875rem] font-medium text-[#1A2D63]";
const VELD_FOUT = "border-red-400 focus:border-red-500 focus:ring-red-200";

type Status = "bezig" | "klaar" | "fout" | null;
type Veld = "naam" | "telefoon" | "website";
const VELDEN: readonly Veld[] = ["naam", "telefoon", "website"];

/** De meldingen voor de verplichte velden; leeg = alles in orde. */
function controleer(m: typeof HUB.formulier.meldingen, naam: string, telefoon: string, website: string): Partial<Record<Veld, string>> {
  const fouten: Partial<Record<Veld, string>> = {};
  if (naam.trim().length < 2) fouten.naam = m.naam;
  if (!telefoon.trim()) fouten.telefoon = m.telefoonLeeg;
  else if (!telefoonOk(telefoon)) fouten.telefoon = m.telefoon;
  if (!website.trim()) fouten.website = m.websiteLeeg;
  else if (!websiteOk(website)) fouten.website = m.website;
  return fouten;
}

/**
 * De website zoals we ze bewaren: zonder https://, www., spaties en een schuine streep achteraan, in kleine
 * letters. Zo mag de bezoeker plakken of typen wat hij wil ("https://www.Jouwbedrijf.be/") en ziet hij
 * meteen de korte vorm (Alex, 10/12: "maak het heel makkelijk om hun website in te geven").
 */
export function websiteNetjes(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, "")
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

function Vraag({ zin, id }: { zin: string; id?: string }) {
  return (
    <h3 id={id} className="text-balance text-[1.3rem] leading-[1.3] text-[#1A2D63] sm:text-[1.55rem]">
      {vetStukken(zin).map((s, i) => (
        <span key={i} className={s.vet ? "font-semibold" : "font-normal"}>
          {s.tekst}
        </span>
      ))}
    </h3>
  );
}

/**
 * Een aangeklikte keuze in het Nederlands, voor de mail, monday en Tuesday: op /hub/en/ kiest
 * de bezoeker in het Engels, Luka leest Nederlands. Dezelfde plaats in de lijst van ./copy.ts.
 */
function inHetNederlands(vragen: typeof HUB.formulier.vragen, vraagId: string, antwoord: string | undefined): string {
  if (!antwoord) return "";
  const i = vragen.find((v) => v.id === vraagId)?.opties?.indexOf(antwoord) ?? -1;
  return (i >= 0 && HUB.formulier.vragen.find((v) => v.id === vraagId)?.opties?.[i]) || antwoord;
}

export function StapFormulier({ bron, meta = {}, kopId }: { bron: string; meta?: Record<string, string>; kopId?: string }) {
  const F = useHub().formulier;
  const VRAGEN = F.vragen;
  const id = useId();
  const [stap, setStap] = useState(0);
  const [antwoorden, setAntwoorden] = useState<Record<string, string>>({});
  // Een vraag met `meer` (copy.ts): meerdere antwoorden, in de volgorde van de lijst.
  const [meerdere, setMeerdere] = useState<Record<string, string[]>>({});
  const [keuzeFout, setKeuzeFout] = useState(false);
  const [naam, setNaam] = useState("");
  const [telefoon, setTelefoon] = useState("");
  const [website, setWebsite] = useState("");
  const [honing, setHoning] = useState(""); // honeypot: blijft leeg bij mensen
  // aanvraag_id (bewaard tot het lukt, ook na herladen), invultijd, tweede honeypot, Turnstile
  const bescherming = useBescherming("hub");
  const [status, setStatus] = useState<Status>(null);
  // Bij een fout: echt mislukt, of geen antwoord binnen de tijd (dan kan het toch zijn aangekomen).
  const [timeout, setTimeoutFout] = useState(false);
  const traag = useTraag(status === "bezig");
  // In dit tabblad vertrok al een aanvraag (ook op een ander formulier): eerst dat zeggen.
  const [alVerstuurd, tochInvullen] = useAlVerstuurd();
  const [venster, setVenster] = useState(false);
  const sluitVenster = useCallback(() => setVenster(false), []);
  // Pas na de eerste poging tot versturen tonen we meldingen; daarna lopen ze mee met wat je typt.
  const [geprobeerd, setGeprobeerd] = useState(false);
  const gemeld = useRef(false);
  const kader = useRef<HTMLDivElement>(null);

  const vraag = VRAGEN[stap];
  const laatste = stap === VRAGEN.length - 1;

  // Anoniem pad (lib/formulier-pad.ts): het formulier kwam in beeld, met de eerste vraag.
  const padBron = meta.bron ?? "";
  const padReel = meta.reel ?? "";
  useEffect(
    () => padInBeeld("hub", kader.current, { bron: padBron, reel: padReel, stap: 1, vragen: VRAGEN.map((v) => v.id) }),
    [padBron, padReel, VRAGEN]
  );

  const naarStap = (n: number) => {
    setStap(n);
    pushEvent("hub_form_stap", { ...meta, stap: String(n + 1) });
    meldPad("hub", { bron: padBron, reel: padReel, gezien: true, stap: n + 1, vragen: VRAGEN.map((v) => v.id), video: kijkProcent(VSL.id) });
    // Op een gsm de vraag weer bovenaan zetten als ze uit beeld zou vallen.
    const top = kader.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) kader.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const kies = (optie: string) => {
    if (!gemeld.current) {
      gemeld.current = true;
      pushEvent("form_start", { ...meta, location: "hub" });
    }
    if (vraag.meer) {
      // Aan of uit; verder gaat met de knop "Volgende".
      setKeuzeFout(false);
      setMeerdere((m) => {
        const nu = m[vraag.id] ?? [];
        const aan = nu.includes(optie) ? nu.filter((o) => o !== optie) : [...nu, optie];
        return { ...m, [vraag.id]: (vraag.opties ?? []).filter((o) => aan.includes(o)) };
      });
      return;
    }
    setAntwoorden((a) => ({ ...a, [vraag.id]: optie }));
    // Even tonen wat je koos, dan door.
    window.setTimeout(() => naarStap(stap + 1), 220);
  };

  /** Wat er op een keuzevraag gekozen is, in het Nederlands (voor de mail, monday en Tuesday). */
  const gekozenNl = (vraagId: string): string[] => {
    const lijst = VRAGEN.find((v) => v.id === vraagId)?.meer ? meerdere[vraagId] ?? [] : antwoorden[vraagId] ? [antwoorden[vraagId]] : [];
    return lijst.map((a) => inHetNederlands(VRAGEN, vraagId, a)).filter(Boolean);
  };

  // A, B, C … op het toetsenbord kiest een optie (niet als je in een veld typt).
  useEffect(() => {
    if (vraag.soort !== "keuze" || status === "klaar") return;
    const opties = vraag.opties ?? [];
    const opToets = (e: KeyboardEvent) => {
      const doel = e.target as HTMLElement | null;
      if (doel && /^(INPUT|TEXTAREA|SELECT)$/.test(doel.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Alleen als het formulier in beeld is.
      const r = kader.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) return;
      const i = LETTERS.indexOf(e.key.toUpperCase());
      if (i >= 0 && i < opties.length) {
        e.preventDefault();
        kies(opties[i]);
      }
    };
    window.addEventListener("keydown", opToets);
    return () => window.removeEventListener("keydown", opToets);
  });

  const bericht = () => {
    const regels = VRAGEN.filter((v) => v.soort === "keuze" && gekozenNl(v.id).length).map((v) => `${v.label}: ${gekozenNl(v.id).join("; ")}`);
    const procent = kijkProcent(VSL.id);
    const vsl = procent === null ? F.vslNiet : F.vslGekeken.replace("{procent}", String(procent));
    return [F.berichtKop, ...regels, vsl].join("\n").trim();
  };

  const fouten = geprobeerd ? controleer(F.meldingen, naam, telefoon, website) : {};

  // Geen dubbele aanvragen bij een dubbelklik: de knop staat uit, en dit vangt de klik ervoor.
  const bezigRef = useRef(false);

  const verstuur = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!laatste) {
      // Een vraag met meerdere antwoorden: minstens één.
      if (vraag.meer && !(meerdere[vraag.id] ?? []).length) {
        setKeuzeFout(true);
        return;
      }
      naarStap(stap + 1);
      return;
    }
    const nuFout = controleer(F.meldingen, naam, telefoon, website);
    const eerste = VELDEN.find((v) => nuFout[v]);
    if (eerste) {
      setGeprobeerd(true);
      meldPad("hub", { fouten: Object.keys(nuFout) });
      const veld = document.getElementById(`${id}-${eerste}`);
      veld?.focus({ preventScroll: true });
      veld?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (bezigRef.current) return;
    bezigRef.current = true;
    setStatus("bezig");
    const kijk = kijkbeurtVoorFormulier();
    // De herkomst van het bezoek (lib/herkomst.ts): het kanaal, de utm's en de eerste link.
    const lead = herkomstVelden();
    // Gestructureerd voor Tuesday (bord Leads › Socials); mail en monday krijgen het bericht zoals voorheen.
    const hub = {
      kanaal: meta.bron ?? "direct",
      reel: meta.reel ?? "",
      vsl_procent: kijkProcent(VSL.id) ?? 0,
      rol: gekozenNl("rol")[0] ?? "",
      grootte: gekozenNl("grootte")[0] ?? "",
      // Meerdere antwoorden (sinds 10/12): een lijst. De open vraag "eerst" bestaat niet meer.
      meeste_tijd: gekozenNl("tijd"),
      // De eerste link van het bezoek (met utm_campaign en utm_content), zodat de advertentie zichtbaar is in Tuesday.
      pagina: lead.pagina,
      kijkbeurt: kijk ? { id: kijk.id, dag: kijk.dag } : null,
    };
    pushEvent("form_submit", { ...meta, location: "hub" });
    const timer = new AbortController();
    const timeout = setTimeout(() => timer.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(SUBMIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: timer.signal,
        body: JSON.stringify({ naam: naam.trim(), telefoonnummer: telefoon.trim(), bedrijfswebsite: websiteNetjes(website), bericht: bericht(), website: honing, bron, hub, herkomst: lead.herkomst, ...bescherming.velden() }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      bescherming.naVersturen(true);
      markeerVerstuurd("hub");
      setStatus("klaar");
      setVenster(true);
      pushEvent("form_submitted", { ...meta, location: "hub" });
      meldPad("hub", { verstuurd: true, video: kijkProcent(VSL.id) });
    } catch (err) {
      bescherming.naVersturen(false);
      setTimeoutFout(isTimeout(err));
      setStatus("fout");
    } finally {
      clearTimeout(timeout);
      bezigRef.current = false;
    }
  };

  if (status === "klaar") {
    const voornaam = naam.trim().split(/\s+/)[0];
    return (
      <div ref={kader} role="status" className="hp-card scroll-mt-6 px-6 py-12 text-center sm:px-12 sm:py-16">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6ECF9]" aria-hidden="true">
          <svg viewBox="0 0 48 48" className="h-7 w-7" fill="none">
            <path d="M12 25 L20 33 L36 15" stroke="#1A2D63" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <p className="hp-display hp-display-sm mx-auto mt-5 max-w-[30rem] text-balance text-[1.4rem] font-semibold leading-[1.25] text-[#1A2D63]">
          {F.bedankt.replace("{naam}", voornaam ? `, ${voornaam}` : "")}
        </p>
        {venster && (
          <BedanktVenster
            tekst={{ ...F.venster, titel: F.venster.titel.replace("{naam}", voornaam ? `, ${voornaam}` : "") }}
            onSluit={sluitVenster}
            onMeer={() => pushEvent("hub_klik", { ...meta, keuze: "bedankt_aanpak" })}
          />
        )}
      </div>
    );
  }

  if (alVerstuurd) {
    return (
      <div ref={kader} className="hp-card scroll-mt-6 px-6 py-8 sm:px-12 sm:py-12">
        <AlOntvangen tekst={F.alOntvangen} onToch={tochInvullen} />
      </div>
    );
  }

  return (
    <div ref={kader} className="hp-card scroll-mt-6 overflow-hidden">
      {/* Wat je te wachten staat: eerst de vragen, pas bij de laatste je gegevens. */}
      <div className="px-5 pt-6 sm:px-8 sm:pt-8">
        <h2 id={kopId} className="hp-display hp-display-sm text-[1.45rem] font-semibold leading-[1.2] text-[#1A2D63] sm:text-[1.875rem]">
          {F.titel}
        </h2>
        <p className="mt-1.5 text-[1rem] leading-[1.5] text-[#3D4766] sm:mt-2 sm:text-[1.1875rem]">{F.uitleg}</p>
      </div>

      {/* Streepjes: één per vraag, de huidige en de vorige gekleurd. */}
      <div className="flex gap-1.5 px-5 pt-5 sm:px-8 sm:pt-6" aria-hidden="true">
        {VRAGEN.map((v, i) => (
          <span key={v.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E3E7EF]">
            <span className={`block h-full rounded-full bg-[#1A2D63] transition-transform duration-300 ease-out origin-left ${i <= stap ? "scale-x-100" : "scale-x-0"}`} />
          </span>
        ))}
      </div>

      {/* Op de gegevensstap controleren we zelf (noValidate), op de andere stappen doet de browser het. */}
      <form onSubmit={verstuur} onBlur={(e) => padVeldVerlaten("hub", e.target)} noValidate={vraag.soort === "gegevens"} className="px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6" aria-labelledby={`${id}-vraag`}>
        {/* "Vraag 2 van 5" groot, links, vlak boven de vraag (Alex 25/11); terug staat rechts. */}
        <div className="flex min-h-[2.25rem] items-center justify-between gap-3">
          <span className="text-[1.0625rem] font-semibold text-[#2F55C4] sm:text-[1.25rem]">
            {F.stapVan.replace("{nu}", String(stap + 1)).replace("{totaal}", String(VRAGEN.length))}
          </span>
          {stap > 0 && (
            <button
              type="button"
              onClick={() => naarStap(stap - 1)}
              className="-mr-2 inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-full px-2 text-[0.875rem] font-medium text-[#1A2D63] transition-colors hover:bg-[#F5F7FB]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {F.terug}
            </button>
          )}
        </div>

        {/* Nieuwe vraag: zakt zacht op zijn plaats, zonder eerst te verdwijnen (geen flikkering onder de balk). */}
        <div key={stap} className="hub-stap-in mt-2">
          <Vraag zin={vraag.vraag} id={`${id}-vraag`} />
          {vraag.soort === "keuze" && vraag.meer && vraag.hint && <p className="mt-2 text-[0.9375rem] text-[#6C7590]">{vraag.hint}</p>}

          {vraag.soort === "keuze" && (
            // Meerdere antwoorden (acht opties): twee kolommen van vier, A tot D links en E tot H rechts (Alex, 10/12).
            <div className={`grid ${vraag.meer ? "mt-4 grid-flow-col grid-cols-2 grid-rows-4 gap-2" : "mt-5 gap-2.5"}`} role="group" aria-labelledby={`${id}-vraag`}>
              {(vraag.opties ?? []).map((optie, i) => {
                const gekozen = vraag.meer ? (meerdere[vraag.id] ?? []).includes(optie) : antwoorden[vraag.id] === optie;
                return (
                  <button
                    key={optie}
                    type="button"
                    onClick={() => kies(optie)}
                    aria-pressed={gekozen}
                    className={`hp-keuze flex w-full items-center rounded-xl border text-left text-[#1A2D63] ${
                      vraag.meer ? "min-h-[3.25rem] gap-2 px-2 py-2 text-[0.875rem] leading-[1.25] sm:gap-3 sm:px-3 sm:text-[0.9375rem]" : "min-h-[3.25rem] gap-3 px-3 py-2.5 text-[1rem] sm:max-w-[30rem]"
                    } ${gekozen && vraag.meer ? "border-[#1A2D63] bg-[#F5F7FB]" : "border-[#1A2D63]/15 bg-white"}`}
                  >
                    <span
                      className={`flex flex-none items-center justify-center rounded-md border font-semibold ${vraag.meer ? "h-6 w-6 text-[0.75rem] sm:h-7 sm:w-7 sm:text-[0.8125rem]" : "h-7 w-7 text-[0.8125rem]"} ${
                        gekozen ? "border-[#1A2D63] bg-[#1A2D63] text-white" : "border-[#1A2D63]/20 bg-[#F5F7FB] text-[#1A2D63]"
                      }`}
                      aria-hidden="true"
                    >
                      {LETTERS[i]}
                    </span>
                    {optie}
                  </button>
                );
              })}
            </div>
          )}
          {keuzeFout && vraag.meer && (
            <p role="alert" className="mt-3 text-[0.875rem] text-red-700">
              {F.meldingen.keuze}
            </p>
          )}

          {vraag.soort === "gegevens" && (
            <>
              {vraag.sub && <p className="mt-2 text-[1rem] leading-[1.55] text-[#3D4766]">{vraag.sub}</p>}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Invoer id={`${id}-naam`} label={F.velden.naam} type="text" autoComplete="given-name" waarde={naam} zet={setNaam} fout={fouten.naam} />
                <Invoer id={`${id}-telefoon`} label={F.velden.telefoon} type="tel" autoComplete="tel" waarde={telefoon} zet={setTelefoon} fout={fouten.telefoon} />
                {/* Tekst in plaats van type="url": "jouwbedrijf.be" volstaat. Bij het verlaten van het veld maken
                    we er zelf de korte vorm van (websiteNetjes), wat de bezoeker ook plakte. */}
                <div className="sm:col-span-2">
                  <Invoer
                    id={`${id}-website`}
                    label={F.velden.website}
                    type="text"
                    inputMode="url"
                    autoComplete="url"
                    placeholder={F.velden.websiteHint}
                    uitleg={F.velden.websiteUitleg}
                    waarde={website}
                    zet={setWebsite}
                    bijVerlaten={() => setWebsite((w) => websiteNetjes(w))}
                    fout={fouten.website}
                  />
                </div>
              </div>
              {bescherming.extraVelden}
              {/* Honeypot: voor mensen onzichtbaar, bots vullen het in. */}
              <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
                <label htmlFor={`${id}-honing`}>Website</label>
                <input id={`${id}-honing`} type="text" tabIndex={-1} autoComplete="off" value={honing} onChange={(e) => setHoning(e.target.value)} />
              </div>
            </>
          )}
        </div>

        {status === "fout" && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-[0.9375rem] text-red-700">
            {(timeout ? F.timeout : F.fout).replace("{email}", CONTACT_EMAIL)}
          </p>
        )}

        {(vraag.soort !== "keuze" || vraag.meer) && (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button type="submit" disabled={status === "bezig"} className="hp-btn hp-btn--primary hp-btn--lg w-full sm:w-auto">
              {laatste ? (status === "bezig" ? F.bezig : status === "fout" ? F.opnieuw : F.verstuur) : F.volgende}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {laatste && status === "bezig" && traag && (
              <p role="status" className="text-[0.9375rem] font-medium text-[#1A2D63]">
                {F.traag}
              </p>
            )}
            {laatste && !(status === "bezig" && traag) && (
              <p className="text-[0.8125rem] text-[#6C7590]">
                {F.privacy}{" "}
                <a href="/privacy/" className="hp-link">{F.privacyLink}</a>
              </p>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

/** Een verplicht veld met zijn melding eronder (alleen zichtbaar als er iets niet klopt). */
function Invoer({
  id,
  label,
  type,
  autoComplete,
  inputMode,
  placeholder,
  uitleg,
  waarde,
  zet,
  bijVerlaten,
  fout,
}: {
  id: string;
  label: string;
  type: "text" | "tel";
  autoComplete: string;
  inputMode?: "url";
  placeholder?: string;
  /** Een korte zin onder het veld (verdwijnt als er een melding staat). */
  uitleg?: string;
  waarde: string;
  zet: (v: string) => void;
  bijVerlaten?: () => void;
  fout?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        required
        autoComplete={autoComplete}
        inputMode={inputMode}
        placeholder={placeholder}
        value={waarde}
        onChange={(e) => zet(e.target.value)}
        onBlur={bijVerlaten}
        {...(inputMode === "url" ? { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})}
        aria-invalid={fout ? true : undefined}
        aria-describedby={fout ? `${id}-fout` : uitleg ? `${id}-uitleg` : undefined}
        className={`${VELD} ${fout ? VELD_FOUT : ""}`}
      />
      {fout && (
        <p id={`${id}-fout`} className="mt-1.5 text-[0.8125rem] leading-[1.4] text-red-700">
          {fout}
        </p>
      )}
      {!fout && uitleg && (
        <p id={`${id}-uitleg`} className="mt-1.5 text-[0.8125rem] leading-[1.4] text-[#6C7590]">
          {uitleg}
        </p>
      )}
    </div>
  );
}
