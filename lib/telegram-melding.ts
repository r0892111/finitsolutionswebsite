/**
 * Een melding op Telegram bij elke nieuwe lead, los van de mail (Alex, 4/12): mislukt of verdwijnt
 * de mail naar contact@, dan weet Alex het toch. De melding noemt geen naam, e-mail of telefoon:
 * enkel het bedrijf (het domein), de bron, een link naar het item in Tuesday en of de mail vertrok.
 *
 * Env in Netlify (allebei nodig, anders doet dit niets):
 *   TELEGRAM_BOT_TOKEN — de sleutel van de bot (BotFather). Nooit loggen.
 *   TELEGRAM_CHAT_ID   — de chat van Alex (of een groep) waar de bot in mag schrijven.
 * Hooguit 4 s per melding; fouten worden gelogd zonder sleutel en zonder inhoud, nooit gegooid.
 */
const TIMEOUT_MS = 4000;

export type MeldingStatus = "off" | "ok" | "failed";

export async function telegramMelding(tekst: string, wie: string): Promise<MeldingStatus> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return "off";
  const timer = new AbortController();
  const t = setTimeout(() => timer.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      signal: timer.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: tekst, disable_web_page_preview: true }),
    });
    if (!res.ok) {
      console.error(`${wie}: Telegram gaf`, res.status);
      return "failed";
    }
    console.log(`${wie}: Telegram-melding verstuurd`);
    return "ok";
  } catch (err) {
    console.error(`${wie}: Telegram niet bereikt`, err instanceof Error ? err.name : "onbekende fout");
    return "failed";
  } finally {
    clearTimeout(t);
  }
}

export interface LeadMelding {
  soort: string; // "Nieuwe aanvraag", "Nieuwe vraag", "Nieuwe cursusaanvraag"
  bedrijf: string; // het domein, of "" (een gratis mailadres: de naam staat in Tuesday)
  bron: string; // "Meta-ads", "Website", …
  link: string; // het item in Tuesday
  tuesday: "off" | "ok" | "failed";
  mail: boolean; // nam Brevo de mail naar contact@ aan?
}

/**
 * De tekst van de melding: platte tekst (sendMessage zonder parse_mode, dus geen opmaak die kan
 * breken), een paar korte regels, zonder persoonsgegevens en zonder ruwe utm's: enkel het label
 * van de bron en het domein van het bedrijf.
 */
export function leadMeldingTekst(m: LeadMelding): string {
  const regels = [`${m.soort} via de website: ${m.bedrijf || "privé-mailadres"}`, `Bron: ${m.bron || "onbekend"}`];
  if (m.tuesday === "ok") regels.push(`Tuesday: ${m.link}`);
  if (m.tuesday === "ok" && !m.mail) regels.push("Mail: MISLUKT. De gegevens staan in Tuesday.");
  if (m.tuesday !== "ok" && m.mail) regels.push("Tuesday: item aanmaken MISLUKT. De gegevens staan in de mail; zet de lead manueel in Tuesday.");
  if (m.tuesday !== "ok" && !m.mail) regels.push("Tuesday en mail MISLUKT: de bezoeker kreeg een foutmelding en kan opnieuw versturen. Kijk de Netlify-log na.");
  if (m.tuesday === "ok" && m.mail) regels.push("Mail: aangenomen door Brevo.");
  return regels.join("\n");
}

export interface InschrijvingMelding {
  domein: string; // enkel wat na de @ staat; het adres zelf staat in Tuesday en Brevo
  bron: string; // "Meta-ads", "Instagram", "Website", …
  ad: string; // de naam van de advertentie of campagne (lib/linknaam.ts), of ""
  post: string; // de code van de post (R012), of ""
  pagina: string; // "hub" of "Gratis materiaal"
  mails: boolean; // vinkte hij de mails aan?
  link: string; // het item in Tuesday
  tuesday: "off" | "ok" | "failed";
}

/**
 * De melding bij een nieuw adres op de mailinglijst (Alex, 10/12). Zelfde regels als de leadmelding:
 * platte tekst, geen persoonsgegevens (dus niet het adres zelf, enkel het domein) en een link naar
 * het item in Tuesday, waar het adres staat.
 */
export function inschrijvingMeldingTekst(m: InschrijvingMelding): string {
  const bron = [m.bron || "onbekend", m.ad ? `ad ${m.ad}` : "", m.post ? `post ${m.post}` : ""].filter(Boolean).join(", ");
  const regels = [
    `Nieuwe inschrijving mailinglijst: een adres op ${m.domein || "onbekend domein"}`,
    `Bron: ${bron}`,
    `Pagina: ${m.pagina}`,
    `Mails: ${m.mails ? "ja" : "nee"}`,
  ];
  regels.push(m.tuesday === "ok" ? `Tuesday: ${m.link}` : "Tuesday: item aanmaken MISLUKT. Het adres staat in Brevo.");
  return regels.join("\n");
}
