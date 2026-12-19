/**
 * POST /api/contact-submit  (via de redirect in netlify.toml)
 *
 * Het contactformulier van de site. Verving de n8n-webhook
 * `website-contact-form`, die stilzwijgend was uitgevallen: de workflow
 * bestond niet meer, de front-end slikte de fout in, en elke lead verdween
 * zonder foutmelding.
 *
 * Deze functie stuurt de inzending als mail via de Brevo API en geeft een
 * echte HTTP-status terug, zodat een storing meteen zichtbaar is.
 *
 * Formulieren die hier binnenkomen: het formulier op de homepage (`bron` eindigt op
 * #startgesprek: naam, e-mail, telefoon en website verplicht), de popup "Plan een kennismaking"
 * (naam, e-mail, telefoon) en het korte vraagformulier op de contactkaart
 * (naam, e-mail, telefoon, website van het bedrijf, bericht). Het onderscheid
 * zit in het veld `bericht`. Het vraagformulier maakt alles verplicht in de
 * browser; hier blijven alleen naam en e-mail verplicht, zodat de popup blijft
 * werken. `bedrijfswebsite` is de echte website, `website` de honeypot.
 *
 * Staan de MONDAY_*-variabelen ingesteld, dan wordt de inzending eerst als
 * item op het leadsbord in monday.com gezet (zie lib/monday/create-item.ts)
 * en krijgt de mail een link naar dat item. Mislukt monday, dan vertrekt de
 * mail toch, met de melding dat de lead manueel moet worden toegevoegd. De
 * mail blijft dus het vangnet.
 *
 * Elke aanvraag gaat daarnaast naar Tuesday (lib/tuesday.ts). Die van het
 * hubformulier (/hub/, met het veld `hub`) als item op het bord Leads › Socials,
 * met het kanaal, de reel en hoe ver de VSL bekeken werd; de kijkbeurt van de
 * VSL-meting krijgt dan "formulier verstuurd". Alle andere (popup, vraagformulier)
 * sinds 25/11 ook naar Socials, groep "Ads en content", met bron Website (het bord
 * Content is weg). Sinds 2/12 stuurt het hubformulier ook het veld `herkomst` mee
 * (lib/herkomst.ts: het kanaal, o.a. "meta-ads" voor de advertenties, en de utm's); die staat
 * als regel in de mail, en `pagina` is de eerste link van het bezoek. Mislukt Tuesday,
 * dan vertrekken mail en monday gewoon; de fout wordt gelogd zonder
 * persoonsgegevens en zonder sleutel.
 *
 * Sinds 25/11 (veiligheidsronde): eerst de wacht (lib/formulier-wacht.ts: Origin, honeypot,
 * invultijd, Turnstile, dubbels via aanvraag_id, hooguit 5 per IP per uur).
 * Sinds 4/12 (een leadmail bereikte Brevo nooit): na Tuesday vertrekken de mail (naar contact@
 * én rechtstreeks naar Alex en Luka) en een Telegram-melding samen, vóór het antwoord aan de
 * bezoeker (lib/lead-melding.ts). Pas daarna, op de achtergrond (waitUntil), het PAPI-seintje
 * (hooguit één per e-mailadres per dag). Mislukt Tuesday én de mail, dan 502 en mag de
 * bezoeker opnieuw met hetzelfde aanvraag_id. Nieuwe functievorm (export default).
 *
 * Sinds 19/12 (Alex: "dubbele aanvraag van iemand, dat is al vaker gebeurd"): dezelfde persoon
 * (zelfde e-mailadres of telefoonnummer) binnen 10 minuten maakt geen tweede item. De bezoeker krijgt
 * gewoon 200; wat hij de tweede keer invulde, komt als update bij het eerste item in Tuesday (lukt dat
 * niet: als mail naar contact@). Geen tweede Telegram-melding en geen tweede PAPI. Het venster staat
 * uitgelegd bij DUBBEL_VENSTER_MS in lib/formulier-wacht.ts.
 *
 * Nodige env-variabelen in Netlify:
 *   BREVO_API_KEY      (verplicht) — Brevo → SMTP & API → API Keys
 *   CONTACT_TO_EMAIL   (optioneel) — ontvanger,  standaard contact@finitsolutions.be
 *   CONTACT_DIRECT_TO  (optioneel) — ook rechtstreeks, standaard alex@ en luka@ (lib/brevo-mail.ts)
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (optioneel, samen) — melding per lead (lib/telegram-melding.ts)
 *   CONTACT_FROM_EMAIL (optioneel) — afzender,   moet een geverifieerde Brevo-sender zijn
 *   MONDAY_API_TOKEN, MONDAY_BOARD_ID (optioneel, samen) — monday.com
 *   MONDAY_GROUP_ID, MONDAY_COL_*, MONDAY_STATUS_LABEL (optioneel) — zie lib/monday/create-item.ts
 *   CRM_API_TOKEN of CRM_SOCIALS_TOKEN (optioneel) — sleutel voor Tuesday. Nooit loggen.
 *   PAPI_GITHUB_TOKEN, TURNSTILE_SECRET_KEY (optioneel) — zie lib/papi.ts en lib/formulier-wacht.ts
 */
import type { Context } from "@netlify/functions";
import { createMondayItem, mondayConfigFromEnv } from "../../lib/monday/create-item";
import { EMAIL_RE, telefoonNetjes } from "../../lib/contact-velden";
// Dezelfde websitecontrole als het cursusformulier.
import { websiteOk } from "../../lib/cursus-aanvraag";
import { eigenPagina } from "../../lib/eigen-pagina";
import { markeerFormulier } from "../../lib/vsl-meting-opslag";
import { eersteStap, kanaalLabel, META_ADS_LABEL, naarTuesdayMetId, TUESDAY, tuesdayItemLink, updateNaarTuesday, type TuesdayStatus } from "../../lib/tuesday";
import { leadMeldingTekst } from "../../lib/telegram-melding";
import { mailEnMelding, papiOpAchtergrond } from "../../lib/lead-melding";
import { aanvraagId, eenRegel, onthoudPersoon, persoonSleutels, vergeet, vergeetPersoon, wacht, zelfdePersoon, type EerdereLead } from "../../lib/formulier-wacht";
import { esc, mailNaarContact } from "../../lib/brevo-mail";
import { HUB } from "../../components/hub/copy";

// monday loopt naast Tuesday en mag nooit langer duren dan Tuesday zelf (5 s).
const MONDAY_TIMEOUT_MS = 5000;

const JSON_HEADERS = { "Content-Type": "application/json" };

// Een gratis mailadres zegt niets over het bedrijf: dan heet het item naar de persoon.
/** Socials › "Ads en content": popup en vraagformulier (vast id, zodat een hernoemde groep niets breekt). */
const SOCIALS_WEBSITE_GROEP = "groep_1";

const GRATIS_MAIL = new Set([
  "gmail.com", "googlemail.com", "hotmail.com", "hotmail.be", "outlook.com", "outlook.be", "live.com", "live.be",
  "msn.com", "icloud.com", "me.com", "yahoo.com", "telenet.be", "skynet.be", "proximus.be", "scarlet.be",
]);
// De mail gaat naar contact@ (lib/brevo-mail.ts): een gedeeld adres, zodat alle vennoten
// de aanvragen binnenkrijgen en een lead niet in één persoonlijke mailbox blijft hangen.

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

// Een keuzeveld van de hub mag alleen een antwoord uit de vaste lijst zijn; anders leeg.
function keuze(t: string, vraagId: string): string {
  const vraag = HUB.formulier.vragen.find((q) => q.id === vraagId);
  return vraag && "opties" in vraag && (vraag.opties as readonly string[]).includes(t) ? t : "";
}

/**
 * De keuzelijst van de kolom "Most time on" in Tuesday (bord Socials): de antwoorden van het formulier
 * tot 10/12. Tuesday weigert een item met een ander label, dus alleen deze gaan naar de kolom; de nieuwe
 * antwoorden (meerdere, andere woorden) staan in "Their message". Wie de pagina nog open had van voor
 * de livegang, stuurt nog een van deze.
 */
const TIJD_IN_TUESDAY: readonly string[] = [
  "Mails beantwoorden",
  "Offertes maken",
  "Gegevens overtypen tussen systemen",
  "Informatie opzoeken die maar één iemand weet",
  "Iets anders",
];

/** De keuzelijst van de kolom "Team size" in Tuesday: de antwoorden van het formulier tot 10/12. Een ander label weigert Tuesday. */
const GROOTTE_IN_TUESDAY: readonly string[] = ["1 tot 9", "10 tot 49", "50 tot 249", "250 of meer"];

/** "Meeste tijd": één antwoord (oud formulier) of een lijst (sinds 10/12); alleen antwoorden uit een vaste lijst, zonder dubbels. */
function tijdKeuzes(v: unknown): string[] {
  const ruw = Array.isArray(v) ? v : [v];
  const uit: string[] = [];
  for (const x of ruw.slice(0, 12)) {
    const s = pickStr(x, 120);
    const ok = keuze(s, "tijd") || (TIJD_IN_TUESDAY.includes(s) ? s : "");
    if (ok && !uit.includes(ok)) uit.push(ok);
  }
  return uit;
}

/** Het korte label van een vraag op de hub ("Rol", "Aantal mensen", "Meeste tijd"), zoals in components/hub/copy.ts. */
function hubLabel(vraagId: string): string {
  const vraag = HUB.formulier.vragen.find((q) => q.id === vraagId);
  return vraag && "label" in vraag ? String(vraag.label) : vraagId;
}

function pickStr(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Alleen kleine letters, cijfers, - en _. */
function slug(x: unknown, max: number): string {
  return typeof x === "string" ? x.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, max) : "";
}

/** "https://www.jouwbedrijf.be/x" → "jouwbedrijf.be"; ongeldig → "". */
function domein(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

interface HubVelden {
  kanaal: string;
  reel: string;
  vslProcent: number;
  rol: string;
  grootte: string;
  meesteTijd: string[];
  eerst: string;
  pagina: string;
  kijkbeurt: { id: string; dag: string } | null;
}

function leesHub(v: unknown): HubVelden | null {
  if (!v || typeof v !== "object") return null;
  const h = v as Record<string, unknown>;
  const procent = typeof h.vsl_procent === "number" && Number.isFinite(h.vsl_procent) ? Math.round(Math.min(100, Math.max(0, h.vsl_procent))) : 0;
  const pagina = pickStr(h.pagina, 500);
  const k = h.kijkbeurt as Record<string, unknown> | null | undefined;
  return {
    kanaal: slug(h.kanaal, 40),
    reel: slug(h.reel, 12).toUpperCase(),
    vslProcent: procent,
    rol: keuze(pickStr(h.rol, 120), "rol"),
    // Een antwoord van het formulier van nu, of (de pagina stond nog open) een van de vier oude.
    grootte: keuze(pickStr(h.grootte, 120), "grootte") || (GROOTTE_IN_TUESDAY.includes(pickStr(h.grootte, 120)) ? pickStr(h.grootte, 120) : ""),
    meesteTijd: tijdKeuzes(h.meeste_tijd),
    eerst: pickStr(h.eerst, 3000),
    pagina: eigenPagina(pagina),
    kijkbeurt: k && typeof k.id === "string" && typeof k.dag === "string" ? { id: k.id, dag: k.dag } : null,
  };
}

/** De herkomst van het bezoek, uit lib/herkomst.ts in de browser. Alles kort en op één regel. */
interface HerkomstVelden {
  bron: string;
  reel: string;
  utm: Array<[string, string]>;
}

function leesHerkomst(v: unknown): HerkomstVelden | null {
  if (!v || typeof v !== "object") return null;
  const h = v as Record<string, unknown>;
  // Een utm-veld: hooguit 100 tekens, één regel, zonder stuurtekens of tekens die in HTML iets betekenen.
  const utm = (["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const)
    .map((k): [string, string] => [k, eenRegel(pickStr(h[k], 100).replace(/[\u0000-\u001f\u007f<>"'`]/g, ""))])
    .filter(([, w]) => w);
  return { bron: slug(h.bron, 40), reel: slug(h.reel, 12).toUpperCase(), utm };
}

/** "meta-ads · utm_source=meta · utm_campaign=…", voor de mail. */
function herkomstRegel(h: HerkomstVelden): string {
  return [h.bron || "direct", h.reel ? `post ${h.reel}` : "", ...h.utm.map(([k, w]) => `${k}=${w}`)].filter(Boolean).join(" · ");
}

type Rij = [string, string | string[]];

/** De rijen als platte tekst (voor de update in Tuesday). */
function rijenTekst(rijen: Rij[]): string {
  return rijen.map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join("; ") : v}`).join("\n");
}

/**
 * Dezelfde persoon kwam de laatste 10 minuten al binnen (Alex 19/12). Geen nieuw item, geen Telegram, geen PAPI:
 * wat hij nu invulde gaat als update bij het eerste item in Tuesday, en lukt dat niet (geen item, Tuesday
 * onbereikbaar) als mail naar contact@, zodat er niets verloren gaat. De bezoeker krijgt altijd 200.
 */
async function tweedeKeer(eerdere: EerdereLead, a: { naam: string; email: string; bron: string; rijen: Rij[] }): Promise<Response> {
  const seconden = Math.max(0, Math.round((Date.now() - Date.parse(eerdere.tijd)) / 1000));
  const kop = `Dezelfde persoon verstuurde ${seconden} s later opnieuw een formulier (${a.bron}). Er is geen tweede item gemaakt; dit vulde hij de tweede keer in:`;
  const inTuesday = eerdere.tuesdayId ? await updateNaarTuesday(eerdere.tuesdayId, `${kop}\n\n${rijenTekst(a.rijen)}`, "contact-submit") : false;
  console.log("contact-submit: zelfde persoon binnen 10 minuten, geen nieuw item", inTuesday ? "(update in Tuesday)" : "(mail)");
  if (!inTuesday) {
    const link = tuesdayItemLink(TUESDAY.socials, eerdere.tuesdayId);
    const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1A2D63">
      <h2 style="margin:0 0 12px">Dezelfde aanvraag opnieuw verstuurd</h2>
      <p style="margin:0 0 16px;font-size:15px">${esc(kop)}</p>
      <table cellpadding="6" style="border-collapse:collapse;font-size:15px">
        ${a.rijen
          .map(([k, v]) => `<tr><td style="color:#6C7590;vertical-align:top">${esc(k)}</td><td><strong>${Array.isArray(v) ? v.map((x) => `&bull; ${esc(x)}`).join("<br>") : esc(v)}</strong></td></tr>`)
          .join("")}
      </table>
      <p style="margin:16px 0 0;font-size:14px;color:#6C7590">Eerste aanvraag in Tuesday: <a href="${esc(link)}" style="color:#1A2D63">${eerdere.tuesdayId ? "het item" : "bord Socials (geen item: kijk de eerste mail na)"}</a>. Voeg wat nieuw is toe aan dat item.</p>
    </div>`;
    try {
      await mailNaarContact({ onderwerp: `Opnieuw verstuurd: ${a.naam}`, html, ...(a.email ? { antwoordAan: { email: a.email, naam: a.naam } } : {}) }, "contact-submit");
    } catch (err) {
      console.error("contact-submit: mail voor de tweede inzending niet verstuurd", err instanceof Error ? err.name : "onbekende fout");
    }
  }
  return json(200, { ok: true, dubbel: true });
}

export default async (req: Request, context: Context): Promise<Response> => {
  if (req.method !== "POST") {
    return json(405, { error: "method_not_allowed" });
  }

  let body: Record<string, unknown>;
  try {
    const b: unknown = await req.json();
    if (!b || typeof b !== "object" || Array.isArray(b)) return json(400, { error: "invalid_json" });
    body = b as Record<string, unknown>;
  } catch {
    return json(400, { error: "invalid_json" });
  }

  // De honeypot (`website`, `controle`) zit in de wacht hieronder, na de controle van de velden.
  const naam = eenRegel(pickStr(body.naam, 120));
  const email = pickStr(body.email, 200);
  // Het nummer zoals we het bewaren ("+32 470 12 34 56"), of "" als het niet klopt (lib/contact-velden.ts).
  const telefoonRuw = pickStr(body.telefoonnummer, 40);
  const telefoon = telefoonNetjes(telefoonRuw);
  let bedrijfswebsite = pickStr(body.bedrijfswebsite, 200);
  const bericht = pickStr(body.bericht, 3000);
  const bron = pickStr(body.bron, 300) || "onbekend";
  // De volledige adresbalk (met ?bron=…) voor Tuesday; de mail en monday houden `bron`.
  const paginaVeld = pickStr(body.pagina, 500);
  // Alleen een adres op onze eigen site: de kolom "Page" in Tuesday is klikbaar.
  const pagina = eigenPagina(paginaVeld) || eigenPagina(bron);
  const herkomst = leesHerkomst(body.herkomst);

  if (!naam) return json(400, { error: "missing_naam" });
  // Het hubformulier (/hub/, of met het veld `hub`) vraagt ook een telefoonnummer, verplicht
  // (Alex, 20/11), en dezelfde controles als in de browser. De popup en het vraagformulier
  // elders op de site houden hun eigen regels.
  const isHub = /^https:\/\/finitsolutions\.be\/hub\//.test(bron);
  const vanHub = isHub || (typeof body.hub === "object" && body.hub !== null);
  // Het e-mailadres is verplicht op elk formulier behalve dat van de hub: dat vraagt sinds 10/12 voornaam,
  // telefoon en website (Alex en Luka; Luka vraagt het adres aan de telefoon). Wie er toch een meestuurt
  // (de pagina stond nog open van voor de livegang), moet een geldig adres geven.
  if ((email || !vanHub) && !EMAIL_RE.test(email)) return json(400, { error: "invalid_email" });
  if (vanHub && naam.length < 2) return json(400, { error: "missing_naam" });
  // Op elk formulier (Alex, 10/12, na een aanvraag met 0000000): wie een nummer geeft, geeft een echt nummer.
  // Op de hub en de homepage is het verplicht; de browser doet dezelfde controle en toont de melding bij het veld.
  if ((telefoonRuw || vanHub) && !telefoon) return json(400, { error: "invalid_telefoon" });
  // Zonder e-mailadres is de website het enige waarmee we het bedrijf vinden (PAPI): dan verplicht.
  if (vanHub && !email && !websiteOk(bedrijfswebsite)) return json(400, { error: "invalid_website" });
  // Met e-mailadres (oud formaat) bleef de website optioneel: een onzinwaarde gaat niet naar Tuesday.
  if (vanHub && bedrijfswebsite && !websiteOk(bedrijfswebsite)) bedrijfswebsite = "";

  // Het formulier op de nieuwe homepage (/#startgesprek en /en/#startgesprek): naam, telefoon en
  // website verplicht (Alex, 25/11: vier verplichte velden op elk formulier, behalve dat van de
  // gratis resources). Dezelfde controles als in de browser.
  const isStart = /^https:\/\/finitsolutions\.be\/(en\/)?#startgesprek$/.test(bron);
  if (isStart && naam.length < 2) return json(400, { error: "missing_naam" });
  if (isStart && !telefoon) return json(400, { error: "invalid_telefoon" });
  if (isStart && !websiteOk(bedrijfswebsite)) return json(400, { error: "invalid_website" });

  // Bots, vreemde sites, dubbels en een vloed stoppen hier (zie lib/formulier-wacht.ts).
  const stop = await wacht(req, context.ip, body, "contact-submit");
  if (stop) return stop;
  const id = aanvraagId(body);

  // Tuesday, monday en de kijkbeurt lopen parallel. Alles gaat naar Socials: de hub naar de
  // eerste groep, popup en vraagformulier naar "Ads en content" (vast id).
  const hub = vanHub ? leesHub(body.hub) : null;

  // Alle velden van het formulier, in de volgorde van het formulier (Alex, 10/12: de keuzevragen stonden
  // niet in de tabel, enkel als losse tekst eronder). Een vraag met meerdere antwoorden wordt een lijstje.
  // De antwoorden van de hub komen uit de gecontroleerde velden (leesHub), niet uit de tekst van de browser.
  const rijen: Array<[string, string | string[]]> = [];
  if (hub) {
    rijen.push([hubLabel("rol"), hub.rol || "—"], [hubLabel("grootte"), hub.grootte || "—"], [hubLabel("tijd"), hub.meesteTijd.length ? hub.meesteTijd : "—"]);
    if (hub.eerst) rijen.push(["Wil als eerste", hub.eerst]);
  }
  rijen.push(
    [hub ? "Voornaam" : "Naam", naam],
    ["E-mail", email || "— (niet gevraagd op de hub: vraag het aan de telefoon)"],
    ["Telefoon", telefoon || "—"],
    ["Website", bedrijfswebsite || "—"]
  );
  if (hub) rijen.push(["Video bekeken", hub.vslProcent > 0 ? `tot ${hub.vslProcent} %` : "niet in dit bezoek"]);
  rijen.push(["Pagina", bron]);
  // Via welk kanaal en welke advertentie de lead binnenkwam (lib/herkomst.ts).
  if (herkomst) rijen.push(["Herkomst", herkomstRegel(herkomst)]);

  // Dezelfde persoon binnen 10 minuten (lib/formulier-wacht.ts): geen tweede item, wel 200.
  const persoon = await persoonSleutels(email, telefoon);
  const { eerdere, tijd: merkTijd } = await zelfdePersoon(persoon);
  if (eerdere) return await tweedeKeer(eerdere, { naam, email, bron, rijen });

  let tuesdayBelofte: Promise<{ status: TuesdayStatus; id: number | null }> = Promise.resolve({ status: "off", id: null });
  // Voor de Telegram-melding: enkel het bedrijf (domein) en de bron, nooit de naam van de persoon.
  const eigenDomein = email.split("@")[1]?.toLowerCase() ?? "";
  const bedrijf = (websiteOk(bedrijfswebsite) ? domein(bedrijfswebsite) : "") || (eigenDomein && !GRATIS_MAIL.has(eigenDomein) ? eigenDomein : "");
  let bronLabel = vanHub ? "Website (hub)" : "Website";
  if (hub) {
    const mailDomein = email.split("@")[1]?.toLowerCase() ?? "";
    const naamItem = domein(bedrijfswebsite) || (mailDomein && !GRATIS_MAIL.has(mailDomein) ? mailDomein : "") || naam;
    const values: Record<string, string | number> = {
      status: "New lead 0%",
      ...eersteStap(),
      bron: kanaalLabel(hub.kanaal),
      vsl_procent: hub.vslProcent,
      contact_name: naam,
      phone: telefoon,
    };
    if (email) values.email = email;
    if (hub.reel) values.reel = hub.reel;
    if (hub.rol) values.contact_role = hub.rol;
    if (bedrijfswebsite) values.website = /^https?:\/\//i.test(bedrijfswebsite) ? bedrijfswebsite : `https://${bedrijfswebsite}`;
    // Zoals "meeste tijd": alleen een antwoord uit de keuzelijst van Tuesday gaat naar de kolom, de rest staat in het bericht.
    const grootteInKolom = GROOTTE_IN_TUESDAY.includes(hub.grootte);
    if (hub.grootte && grootteInKolom) values.grootte = hub.grootte;
    const grootteRegel = hub.grootte && !grootteInKolom ? `Aantal mensen: ${hub.grootte}` : "";
    // De kolom is een keuzelijst met één antwoord uit de oude lijst (TIJD_IN_TUESDAY); al de rest staat in het bericht.
    if (hub.meesteTijd.length === 1 && TIJD_IN_TUESDAY.includes(hub.meesteTijd[0])) values.meeste_tijd = hub.meesteTijd[0];
    const tijdRegel = hub.meesteTijd.length ? `Meeste tijd gaat naar: ${hub.meesteTijd.join("; ")}` : "";
    const bij = hub.eerst ? [hub.eerst] : [grootteRegel, tijdRegel].filter(Boolean);
    if (bij.length) values.message = bij.join("\n");
    if (hub.pagina) values.pagina = hub.pagina;
    bronLabel = String(values.bron);
    tuesdayBelofte = naarTuesdayMetId(TUESDAY.socials, { name: naamItem, values }, "contact-submit");
  } else if (!vanHub) {
    // Popup en vraagformulier: sinds Luka het bord Content op 25/11 weghaalde, ook naar Socials,
    // groep "Ads en content" (vast id), met bron Website. De popup heeft geen bericht.
    // Kwam de bezoeker via een advertentie op Meta binnen (en klikte hij daarna door naar een
    // ander formulier dan dat van de hub), dan blijft dat de bron.
    const mailDomein = email.split("@")[1]?.toLowerCase() ?? "";
    const naamItem = domein(bedrijfswebsite) || (mailDomein && !GRATIS_MAIL.has(mailDomein) ? mailDomein : "") || naam;
    const values: Record<string, string | number> = {
      status: "New lead 0%",
      ...eersteStap(),
      bron: herkomst?.bron === "meta-ads" ? META_ADS_LABEL : "Website",
      contact_name: naam,
      email,
      message: bericht || "Wil een kennismaking plannen (popup op de website).",
    };
    if (pagina) values.pagina = pagina;
    if (telefoon) values.phone = telefoon;
    if (bedrijfswebsite && websiteOk(bedrijfswebsite)) {
      values.website = /^https?:\/\//i.test(bedrijfswebsite) ? bedrijfswebsite : `https://${bedrijfswebsite}`;
    }
    bronLabel = String(values.bron);
    tuesdayBelofte = naarTuesdayMetId(TUESDAY.socials, { name: naamItem, group_id: SOCIALS_WEBSITE_GROEP, values }, "contact-submit");
  }
  const kijkBelofte = hub?.kijkbeurt
    ? markeerFormulier(hub.kijkbeurt.id, hub.kijkbeurt.dag).catch(() => console.error("contact-submit: kijkbeurt niet bijgewerkt"))
    : Promise.resolve();

  // monday naast Tuesday; de mail zegt daarna of de lead er staat.
  const monday = mondayConfigFromEnv();
  const mondayBelofte: Promise<string> = (async () => {
    if (!monday) return "";
    const mondayTimer = new AbortController();
    const mondayTimeout = setTimeout(() => mondayTimer.abort(), MONDAY_TIMEOUT_MS);
    try {
      const item = await createMondayItem(
        monday,
        { naam, email, telefoon, bedrijfswebsite, bericht, bron },
        mondayTimer.signal
      );
      return `<p style="margin:16px 0 0;font-size:14px;color:#6C7590">monday: <a href="${esc(item.url)}" style="color:#1A2D63">item #${esc(item.id)}</a></p>`;
    } catch (err) {
      console.error("contact-submit: monday-item mislukt", err instanceof Error ? err.name : "onbekende fout");
      return `<p style="margin:16px 0 0;font-size:14px;color:#b45309">monday: lead aanmaken mislukt, voeg deze manueel toe.</p>`;
    } finally {
      clearTimeout(mondayTimeout);
    }
  })();

  const tuesday = await tuesdayBelofte;
  const tuesdayStatus = tuesday.status;
  // Het merkje van deze persoon krijgt het item, zodat een tweede inzending er een update bij kan zetten.
  if (tuesdayStatus === "ok") await onthoudPersoon(persoon, merkTijd, tuesday.id);
  const tuesdayLink = tuesdayItemLink(TUESDAY.socials, tuesday.id);
  await kijkBelofte;
  const bord = "Socials";
  const tuesdayRegel =
    tuesdayStatus === "ok"
      ? `<p style="margin:8px 0 0;font-size:14px;color:#6C7590">Tuesday: <a href="${esc(tuesdayLink)}" style="color:#1A2D63">item op het bord ${bord}</a>.</p>`
      : tuesdayStatus === "failed"
        ? `<p style="margin:8px 0 0;font-size:14px;color:#b45309">Tuesday: item aanmaken mislukt, voeg deze manueel toe op het bord ${bord}.</p>`
        : "";

  // Het bericht van de hub is de samenvatting die de browser maakt van dezelfde antwoorden: die staan nu
  // in de tabel, en de mail heet een aanvraag. Zonder leesbare hub-velden (zou niet mogen) blijft het
  // bericht als vangnet staan.
  const isVraag = bericht.length > 0 && !hub;
  const titel = isVraag ? "Nieuwe vraag via de website" : "Nieuwe aanvraag via de website";
  const onderwerp = isVraag ? `Nieuwe vraag: ${naam}` : `Nieuwe aanvraag: ${naam}`;

  const html = (mondayRegel: string, extra: string) => `
    <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1A2D63">
      <h2 style="margin:0 0 16px">${titel}</h2>
      <table cellpadding="6" style="border-collapse:collapse;font-size:15px">
        ${rijen
          .map(
            ([k, v]) =>
              `<tr><td style="color:#6C7590;vertical-align:top">${esc(k)}</td><td><strong>${
                Array.isArray(v) ? v.map((x) => `&bull; ${esc(x)}`).join("<br>") : esc(v)
              }</strong></td></tr>`
          )
          .join("")}
      </table>
      ${
        isVraag
          ? `<p style="margin:20px 0 6px;color:#6C7590">Vraag</p>
      <p style="margin:0;white-space:pre-wrap;font-size:15px">${esc(bericht)}</p>`
          : ""
      }
      ${mondayRegel}
      ${tuesdayRegel}
      ${extra}
    </div>`;
  // De mail mag nooit stranden op iets anders: eigen try/catch, en monday hooguit 5 s (zie boven).
  const mail = async (): Promise<boolean> => {
    try {
      return await mailNaarContact({ onderwerp, html: html(await mondayBelofte, ""), ...(email ? { antwoordAan: { email, naam } } : {}) }, "contact-submit");
    } catch (err) {
      console.error("contact-submit: mail niet verstuurd", err instanceof Error ? err.name : "onbekende fout");
      return false;
    }
  };
  // Mail en Telegram VOOR het antwoord aan de bezoeker; de PAPI daarna (zie lib/lead-melding.ts).
  const { mailOk } = await mailEnMelding(mail, (mailVertrok) =>
    leadMeldingTekst({
      soort: isVraag ? "Nieuwe vraag" : "Nieuwe aanvraag",
      bedrijf,
      bron: bronLabel,
      link: tuesdayLink,
      tuesday: tuesdayStatus,
      mail: mailVertrok,
    }),
    "contact-submit"
  );

  if (tuesdayStatus === "ok") {
    // Pas na "ok" het PAPI-seintje (lib/papi.ts), anders vindt de automaat de lead nog niet.
    context.waitUntil(papiOpAchtergrond(email || telefoon.replace(/\D/g, "") || id || naam, bedrijf, tuesdayLink, "contact-submit"));
    return json(200, { ok: true, tuesday: tuesdayStatus });
  }

  // Geen Tuesday: de mail is het vangnet. Mislukt die ook, dan mag de bezoeker opnieuw.
  if (!mailOk) {
    await vergeet(id);
    await vergeetPersoon(persoon);
    return json(502, { error: "mail_failed" });
  }
  return json(200, { ok: true, tuesday: tuesdayStatus });
};

