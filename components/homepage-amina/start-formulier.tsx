"use client";

/**
 * Het formulier onderaan de homepage: een gratis startgesprek aanvragen.
 *
 * Gaat naar dezelfde Netlify Function als de andere formulieren
 * (/api/contact-submit: eerst een item op monday, dan de mail via Brevo), met
 * dezelfde velden als het vraagformulier op /contact. `website` is de honeypot
 * tegen bots; `bedrijfswebsite` is de echte website.
 *
 * Naam, e-mail, telefoon en website zijn verplicht (Alex, 25/11: zo op elk
 * formulier van de site, behalve dat van de gratis resources). Alleen de vraag
 * is optioneel. De server controleert hetzelfde (lib/contact-velden.ts).
 */

import { useId, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useBescherming } from "@/components/formulier-bescherming";
import { pushEvent } from "@/lib/analytics";
import { herkomstVelden } from "@/lib/herkomst";
import { EMAIL_RE, TELEFOON_FOUT, telefoonOk, websiteOk } from "@/lib/contact-velden";
import { CONTACT_EMAIL } from "@/lib/finit-links";
import type { Copy, Taal } from "./copy";
import { AlOntvangen, useAlVerstuurd, useTraag } from "@/components/al-ontvangen";
import { isTimeout, markeerVerstuurd } from "@/lib/aanvraag-verstuurd";

const SUBMIT_URL = "/api/contact-submit";
// Ruim boven het slechtste geval van de functie (Turnstile, Tuesday, mail, koude start): met 10 s zag een
// bezoeker soms "lukte niet" terwijl de aanvraag wel binnenkwam (Alex 19/12).
const TIMEOUT_MS = 25000;

type Status = "leeg" | "bezig" | "klaar" | "fout";

// De velden van de live site (components/home/vraag-formulier.tsx).
const VELD =
  "w-full rounded-xl border border-[#1A2D63]/15 bg-white px-4 py-3 text-[1rem] text-[#1A2D63] placeholder:text-[#6C7590]/60 transition focus:border-[#1A2D63]/40 focus:outline-none focus:ring-2 focus:ring-[#1A2D63]/15";
const LABEL = "mb-1.5 block text-[0.8125rem] font-medium text-[#1A2D63]";

const FOUTEN: Record<Taal, { naam: string; email: string; telefoon: string; website: string; optioneel: string }> = {
  nl: {
    naam: "Vul je naam in.",
    email: "Vul een geldig e-mailadres in, bijvoorbeeld naam@jouwbedrijf.be.",
    telefoon: TELEFOON_FOUT.nl,
    website: "Vul de website van je bedrijf in, bijvoorbeeld jouwbedrijf.be.",
    optioneel: "optioneel",
  },
  en: {
    naam: "Enter your name.",
    email: "Enter a valid email address, for example name@yourcompany.be.",
    telefoon: TELEFOON_FOUT.en,
    website: "Enter your company website, for example yourcompany.be.",
    optioneel: "optional",
  },
};

export function StartFormulier({ t, taal }: { t: Copy["slot"]["formulier"]; taal: Taal }) {
  const id = useId();
  const f = FOUTEN[taal];
  const [naam, setNaam] = useState("");
  const [email, setEmail] = useState("");
  const [telefoon, setTelefoon] = useState("");
  const [bedrijfswebsite, setBedrijfswebsite] = useState("");
  const [bericht, setBericht] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: onzichtbaar, blijft leeg bij mensen
  const [fouten, setFouten] = useState<{ naam?: string; email?: string; telefoon?: string; bedrijfswebsite?: string }>({});
  const [status, setStatus] = useState<Status>("leeg");
  // Invultijd, één id per aanvraag (tegen dubbels), honeypot en Turnstile: zie formulier-bescherming.tsx.
  const bescherming = useBescherming("home");
  const bezigRef = useRef(false);
  const [timeout, setTimeoutFout] = useState(false);
  const traag = useTraag(status === "bezig");
  // Alex 19/12: na het hubformulier kwam iemand via "Lees hoe we te werk gaan" hier en vulde alles nog eens in.
  const [alVerstuurd, tochInvullen] = useAlVerstuurd();

  const verstuur = async (e: React.FormEvent) => {
    e.preventDefault();
    // Twee klikken vlak na elkaar (voor de knop uit staat): maar één aanvraag.
    if (status === "bezig" || bezigRef.current) return;
    const nieuw: typeof fouten = {};
    if (naam.trim().length < 2) nieuw.naam = f.naam;
    if (!EMAIL_RE.test(email.trim())) nieuw.email = f.email;
    if (!telefoonOk(telefoon)) nieuw.telefoon = f.telefoon;
    if (!websiteOk(bedrijfswebsite)) nieuw.bedrijfswebsite = f.website;
    setFouten(nieuw);
    const eerste = (["naam", "email", "telefoon", "bedrijfswebsite"] as const).find((k) => nieuw[k]);
    if (eerste) {
      document.getElementById(`${id}-${eerste}`)?.focus();
      return;
    }

    bezigRef.current = true;
    setStatus("bezig");
    pushEvent("form_submit", { location: "home_startgesprek", taal });
    const timer = new AbortController();
    const timeout = setTimeout(() => timer.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(SUBMIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: timer.signal,
        body: JSON.stringify({
          naam: naam.trim(),
          email: email.trim(),
          telefoonnummer: telefoon.trim(),
          bedrijfswebsite: bedrijfswebsite.trim(),
          // Zonder bericht behandelt de functie het als de oude popup; met bericht als een vraag.
          bericht: bericht.trim() || (taal === "nl" ? "Wil een conversatie boeken (formulier op de homepage)." : "Wants to book a conversation (form on the English homepage)."),
          website,
          bron: `https://finitsolutions.be/${taal === "en" ? "en/" : ""}#startgesprek`,
          pagina: window.location.href,
          herkomst: herkomstVelden().herkomst,
          ...bescherming.velden(),
        }),
      });
      bescherming.naVersturen(res.ok);
      if (!res.ok) throw new Error(`status ${res.status}`);
      markeerVerstuurd("home");
      setStatus("klaar");
      pushEvent("form_submitted", { location: "home_startgesprek", taal });
    } catch (err) {
      setTimeoutFout(isTimeout(err));
      setStatus("fout");
    } finally {
      clearTimeout(timeout);
      bezigRef.current = false;
    }
  };

  if (status === "klaar") {
    return (
      <div role="status" className="py-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6ECF9] text-[#1A2D63]" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none">
            <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <p className="hp-display hp-display-sm mt-5 text-[1.3rem] font-semibold leading-[1.2] text-[#1A2D63]">{t.bedankt}</p>
        <p className="mt-2 text-[1rem] leading-[1.6] text-[#3D4766]">{t.bedanktSub}</p>
      </div>
    );
  }

  if (alVerstuurd) return <AlOntvangen tekst={t.alOntvangen} onToch={tochInvullen} />;

  return (
    <form onSubmit={verstuur} noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-naam`} className={LABEL}>{t.naam}</label>
          <input id={`${id}-naam`} type="text" autoComplete="name" value={naam} onChange={(e) => setNaam(e.target.value)} className={VELD} aria-invalid={!!fouten.naam} aria-describedby={fouten.naam ? `${id}-naam-fout` : undefined} />
          {fouten.naam && <p id={`${id}-naam-fout`} className="nh-fout">{fouten.naam}</p>}
        </div>
        <div>
          <label htmlFor={`${id}-email`} className={LABEL}>{t.email}</label>
          <input id={`${id}-email`} type="email" autoComplete="email" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} className={VELD} aria-invalid={!!fouten.email} aria-describedby={fouten.email ? `${id}-email-fout` : undefined} />
          {fouten.email && <p id={`${id}-email-fout`} className="nh-fout">{fouten.email}</p>}
        </div>
        <div>
          <label htmlFor={`${id}-telefoon`} className={LABEL}>{t.telefoon}</label>
          <input id={`${id}-telefoon`} type="tel" autoComplete="tel" value={telefoon} onChange={(e) => setTelefoon(e.target.value)} className={VELD} aria-invalid={!!fouten.telefoon} aria-describedby={fouten.telefoon ? `${id}-telefoon-fout` : undefined} />
          {fouten.telefoon && <p id={`${id}-telefoon-fout`} className="nh-fout">{fouten.telefoon}</p>}
        </div>
        <div>
          <label htmlFor={`${id}-bedrijfswebsite`} className={LABEL}>{t.website}</label>
          {/* Tekst in plaats van type="url": zo mag "jouwbedrijf.be" zonder https:// ervoor. */}
          <input id={`${id}-bedrijfswebsite`} type="text" inputMode="url" autoComplete="url" spellCheck={false} value={bedrijfswebsite} onChange={(e) => setBedrijfswebsite(e.target.value)} className={VELD} aria-invalid={!!fouten.bedrijfswebsite} aria-describedby={fouten.bedrijfswebsite ? `${id}-bedrijfswebsite-fout` : undefined} />
          {fouten.bedrijfswebsite && <p id={`${id}-bedrijfswebsite-fout`} className="nh-fout">{fouten.bedrijfswebsite}</p>}
        </div>
      </div>
      <div className="mt-5">
        <label htmlFor={`${id}-bericht`} className={LABEL}>
          {t.bericht} <span className="font-normal text-[#6C7590]">({f.optioneel})</span>
        </label>
        <textarea id={`${id}-bericht`} rows={3} value={bericht} onChange={(e) => setBericht(e.target.value)} className={`${VELD} resize-y`} />
      </div>

      {/* Honeypot: voor mensen onzichtbaar en niet te bereiken, bots vullen het in. */}
      <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>
      {bescherming.extraVelden}

      {status === "fout" && (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-[0.875rem] leading-[1.5] text-red-700">
          {(timeout ? t.timeout : t.fout).replace("{email}", CONTACT_EMAIL)}
        </p>
      )}

      <div className="mt-6">
        <button type="submit" disabled={status === "bezig"} className="hp-btn hp-btn--accent hp-btn--lg w-full sm:w-auto">
          {status === "bezig" ? t.bezig : status === "fout" ? t.opnieuw : t.knop}
          {status !== "bezig" && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </button>
        {status === "bezig" && traag && (
          <p role="status" className="mt-3 text-[0.9375rem] font-medium text-[#1A2D63]">
            {t.traag}
          </p>
        )}
      </div>
    </form>
  );
}
