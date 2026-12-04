/**
 * Eén mail naar contact@ via de Brevo API, voor de formulierfuncties. Hooguit 4 s:
 * de bezoeker mag nooit wachten op een trage mailserver. Geeft true als Brevo de mail
 * aannam; fouten worden gelogd zonder persoonsgegevens en zonder sleutel.
 *
 * Env: BREVO_API_KEY (verplicht), CONTACT_TO_EMAIL en CONTACT_FROM_EMAIL (optioneel).
 */
const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const TIMEOUT_MS = 4000;

// contact@ is een Google-groep: houdt die een mail vast (moderatie, spam), dan ziet niemand de lead.
// Daarom gaat de mail ook rechtstreeks naar wie de leads opvolgt (Alex, 4/12: "de leadmail MOET
// aankomen"; Luka belt op basis van deze mail). Beide variabelen mogen meerdere adressen bevatten,
// gescheiden door komma's; CONTACT_DIRECT_TO="-" zet de rechtstreekse ontvangers uit.
export const TO_EMAIL = process.env.CONTACT_TO_EMAIL || "contact@finitsolutions.be";
const DIRECT_TO = process.env.CONTACT_DIRECT_TO || "alex@finitsolutions.be,luka@finitsolutions.be";

function adressen(lijst: string): string[] {
  return lijst.split(",").map((a) => a.trim().toLowerCase()).filter((a) => a.includes("@"));
}
const ONTVANGERS = Array.from(new Set(adressen(TO_EMAIL).concat(adressen(DIRECT_TO)))).map((email) => ({ email }));
const FROM_EMAIL = process.env.CONTACT_FROM_EMAIL || "alex@finitsolutions.be";

export async function mailNaarContact(
  m: { onderwerp: string; html: string; antwoordAan?: { email: string; naam: string } },
  wie: string
): Promise<boolean> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.error(`${wie}: BREVO_API_KEY ontbreekt`);
    return false;
  }
  const timer = new AbortController();
  const t = setTimeout(() => timer.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      signal: timer.signal,
      headers: { "api-key": apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Finit website", email: FROM_EMAIL },
        to: ONTVANGERS,
        // Antwoorden gaat rechtstreeks naar de lead.
        // Geen { of } naar Brevo, ook niet in onderwerp of naam (zie esc hieronder).
        ...(m.antwoordAan ? { replyTo: { email: m.antwoordAan.email, name: zonderAccoladesTekst(m.antwoordAan.naam) } } : {}),
        subject: zonderAccoladesTekst(m.onderwerp),
        htmlContent: zonderAccoladesHtml(m.html),
      }),
    });
    if (!res.ok) {
      console.error(`${wie}: Brevo gaf`, res.status);
      return false;
    }
    // Het bewijs dat de mail vertrok: met dit messageId vind je hem terug in Brevo → Transactional → Logs.
    // Geen naam, geen adres, geen onderwerp in de log.
    const antwoord = (await res.json().catch(() => null)) as { messageId?: unknown } | null;
    const messageId = typeof antwoord?.messageId === "string" ? antwoord.messageId : "onbekend";
    console.log(`${wie}: mail aangenomen door Brevo`, res.status, messageId, `${ONTVANGERS.length} ontvanger(s)`);
    return true;
  } catch (err) {
    console.error(`${wie}: Brevo niet bereikt`, err instanceof Error ? err.name : "onbekende fout");
    return false;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Alles wat de bezoeker intypt komt in de mail: escapen houdt de HTML heel. Ook { en }: Brevo leest
 * htmlContent als sjabloon, en een `{{` (bv. in een kapotte utm van een advertentie, 4/12) laat de mail
 * bij Brevo stranden ("'}}' expected"), terwijl de API eerst gewoon 201 antwoordt.
 */
export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\{/g, "&#123;")
    .replace(/\}/g, "&#125;");
}

/**
 * Vangnet voor Brevo's sjabloontaal, op de hele mail: geen enkele { of } mag Brevo bereiken.
 * In de HTML worden ze entiteiten (onze eigen opmaak gebruikt geen accolades); in het onderwerp en de
 * naam (platte tekst, daar toont een entiteit zich letterlijk) worden het gewone haakjes.
 */
export function zonderAccoladesHtml(html: string): string {
  return html.replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
}
export function zonderAccoladesTekst(s: string): string {
  return s.replace(/\{/g, "(").replace(/\}/g, ")");
}

/** De regel over de PAPI onderaan de mail. */
export function papiRegel(status: "off" | "ok" | "failed" | "overgeslagen"): string {
  if (status === "failed")
    return `<p style="margin:8px 0 0;font-size:14px;color:#b45309">PAPI: het seintje aan GitHub mislukte (twee keer). Start de PAPI voor deze lead manueel.</p>`;
  if (status === "overgeslagen")
    return `<p style="margin:8px 0 0;font-size:14px;color:#6C7590">PAPI: geen nieuw seintje, er vertrok vandaag al een voor dit e-mailadres.</p>`;
  return "";
}
