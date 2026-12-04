/**
 * Wat na een nieuwe lead moet gebeuren, voor contact-submit en cursus-aanvraag (sinds 4/12).
 *
 * Op 4/12 bereikte de mail voor een lead Brevo nooit: ze vertrok op de achtergrond (waitUntil),
 * pas na het PAPI-seintje, en die achtergrondstap liep niet af. Daarom nu:
 *  1. mail en Telegram-melding samen, VOOR het antwoord aan de bezoeker (mailEnMelding);
 *  2. pas daarna, op de achtergrond, het PAPI-seintje (papiOpAchtergrond).
 * Een paar seconden wachten voor de bezoeker is beter dan een lead die niemand ziet.
 */
import { papiSeintje } from "./papi";
import { papiMagVandaag } from "./formulier-wacht";
import { telegramMelding } from "./telegram-melding";

/**
 * Mail en Telegram tegelijk; geen van beide kan de andere tegenhouden. De eerste melding zegt
 * "mail vertrokken"; mislukt de mail toch, dan volgt een tweede melding die dat zegt.
 */
export async function mailEnMelding(
  mail: () => Promise<boolean>,
  tekst: (mailVertrok: boolean) => string,
  wie: string
): Promise<{ mailOk: boolean }> {
  const veiligeMail = mail().catch((err: unknown) => {
    console.error(`${wie}: mail niet verstuurd`, err instanceof Error ? err.name : "onbekende fout");
    return false;
  });
  const [mailOk, eerste] = await Promise.all([veiligeMail, telegramMelding(tekst(true), wie)]);
  if (!mailOk && eerste !== "off") await telegramMelding(tekst(false), wie);
  return { mailOk };
}

/** Het PAPI-seintje (hooguit één per e-mailadres per dag). Mislukt het, dan een Telegram-melding. */
export async function papiOpAchtergrond(email: string, bedrijf: string, link: string, wie: string): Promise<void> {
  try {
    const papi = (await papiMagVandaag(email)) ? await papiSeintje(wie) : "overgeslagen";
    if (papi === "failed") {
      await telegramMelding(`PAPI-seintje mislukt (twee keer) voor ${bedrijf || "een lead"}: start de PAPI manueel.\n${link}`, wie);
    }
  } catch (err) {
    console.error(`${wie}: PAPI-stap mislukt`, err instanceof Error ? err.name : "onbekende fout");
  }
}
