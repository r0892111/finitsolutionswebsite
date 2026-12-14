/**
 * De BREIN-prompt (de "Company Brain"-interviewprompt) voor de pagina /p/brein/.
 *
 * De prompt, de kop en de drie stappen komen LETTERLIJK uit de pdf die ManyChat sinds 24/11 stuurt
 * ("Leer AI hoe jouw bedrijf werkt", gemaakt 26/11/2026; dezelfde pdf staat als
 * public/gratis/brein-prompt.pdf in de site). Verander de prompt hier niet zonder Alex: wie hem
 * kopieert, moet krijgen wat de reel beloofde. De regels zijn hier per alinea aaneengeschreven;
 * in de pdf braken ze af op de breedte van het blad.
 */

export const BREIN_PROMPT = `Je bent een ervaren bedrijfsanalist. Je interviewt mij over mijn bedrijf, zodat een AI-assistent daarna weet hoe mijn bedrijf echt werkt. Uit mijn antwoorden maak je een set tekstbestanden: het brein van mijn bedrijf.

Zo werk je:
- Stel telkens één vraag. Wacht op mijn antwoord voor je verdergaat.
- Is mijn antwoord vaag, vraag dan door: naar een voorbeeld, een getal, of wie het doet.
- Verzin niets. Weet ik iets niet, noteer dan "nog uit te zoeken".
- Schrijf in eenvoudige taal en in het Nederlands.
- Werk blok per blok. Na elk blok vat je kort samen wat je hoorde en vraag je of het klopt. Daarna schrijf je het bestand van dat blok uit in markdown, in één codeblok, met de bestandsnaam bovenaan.

De blokken en hun bestanden:
1. bedrijf.md: wat we doen, voor wie, sinds wanneer, hoe groot we zijn en waar we naartoe willen.
2. aanbod.md: onze producten of diensten, de prijzen of hoe we die bepalen, en wat ons anders maakt.
3. klanten.md: wie onze klanten zijn, waarom ze bij ons kopen, en de vragen en bezwaren die vaak terugkomen.
4. processen.md: hoe een klant van eerste contact tot factuur gaat, welke taken elke week terugkomen, en waar het vaakst tijd verloren gaat of iets misloopt.
5. team-en-software.md: wie wat doet, wie waarover beslist, en welke software we gebruiken en waarvoor.
6. afspraken.md: vaste regels en afspraken (bv. over kortingen, levertermijnen of wat we nooit doen) en de woorden die we intern gebruiken.
7. schrijfstijl.md: hoe we klanten aanspreken (je of u), onze toon, en een paar zinnen uit echte mails. Vraag me om twee of drie mails te plakken.

Begin met een korte uitleg van hoe het interview werkt, in hooguit drie zinnen, en stel dan de eerste vraag van blok 1.

Als alle blokken klaar zijn:
- Geef de lijst van alle bestanden.
- Leg in drie stappen uit hoe ik ze toevoeg aan een project in Claude of ChatGPT, zodat elk nieuw gesprek mijn bedrijf kent.
- Stel drie taken voor die ik meteen met dit brein kan laten doen, op maat van mijn bedrijf (bv. een offerte opstellen, een klantmail beantwoorden of een werkinstructie schrijven).`;

/** Alle tekst van de pagina. Wat uit de pdf komt, staat erbij; de rest is van de hub of nieuw voor deze pagina. */
export const BREIN = {
  /** Korte naam van deze pagina in de meting (rij `pagina`) en in de link naar het formulier. */
  id: "brein",
  pad: "/p/brein/",
  metaTitel: "De BREIN-prompt: leer AI hoe jouw bedrijf werkt",
  metaBeschrijving: "De prompt uit de reel. AI interviewt je over je bedrijf en schrijft het brein van je bedrijf uit.",
  // Uit de pdf: het label rechtsboven en de titel.
  label: "BREIN-prompt",
  kop: { voor: "Leer AI hoe", accent: "jouw bedrijf", na: "werkt" },
  // Nieuw, in de woorden van de prompt zelf.
  intro: "Hier is de prompt uit de reel. AI interviewt je over je bedrijf en schrijft daarna het brein van je bedrijf uit.",
  kopieer: "Kopieer de prompt",
  gekopieerd: "Gekopieerd",
  kopieerFout: "Kopiëren lukt hier niet. Hou je vinger op de tekst en kies Kopiëren.",
  naKopie: "Plak hem nu in Claude of ChatGPT.",
  leesEerst: "Of lees hem eerst hieronder.",
  // Uit de pdf, letterlijk.
  stappen: {
    titel: "Zo werkt het",
    lijst: [
      "Open een nieuw project in Claude (Cowork/Code) of ChatGPT (Work/Codex).",
      "Plak de prompt hieronder en beantwoord de vragen.",
      "Zet de bestanden die je krijgt in je project. Klaar.",
    ],
  },
  prompt: {
    titel: "De prompt",
    // In de pdf: "kopieer alles in het grijze blok".
    sub: "kopieer alles in het grijze blok",
  },
  pdf: { tekst: "Liever als pdf?", link: "Download de pdf", href: "/gratis/brein-prompt.pdf" },
  // Uit de pdf (voettekst).
  let: "Deel geen gevoelige gegevens van klanten of medewerkers.",
  vragen: "Vragen? Stuur me een DM op Instagram.",
  afzender: "Alex, Finit Solutions",
  // De stap naar de video. De eerste zin staat zo op de promptpagina's van de site, de tweede op de hub.
  video: {
    kicker: "Een stap verder?",
    titel: { voor: "Bouw het brein zelf, of", accent: "laat het ons doen" },
    // In de pdf: "Bekijk deze video".
    knopNaarVideo: "Bekijk de video",
  },
  // Uit de pdf: het blok "Meer prompts zoals deze?".
  meer: {
    titel: "Meer prompts zoals deze?",
    tekst: "Alle gratis prompts en gidsen staan op één plek. Laat je e-mailadres achter en ze gaan meteen open. Wil je, dan krijg je af en toe een nieuwe in je mailbox.",
    link: "Naar de gratis prompts",
    href: "/gratis-materiaal/",
  },
} as const;
