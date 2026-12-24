/**
 * ALLE tekst van de eindejaarspagina (finitsolutions.be/eindejaar/), de landingspagina van de
 * eindejaarsadvertentie van Alex ("Heb je nog budget over voor 2026?", 24/12/2026).
 *
 * Zelfde opbouw als de hub (components/hub/copy.ts): wat hier niet staat, komt van de hub
 * (formulier, speler, gratis-materiaalstrook). Het aanbod volgt Karels scope van 17/12/2026
 * (company brain op Finit OS: opstart + licentie per maand met een jaarcontract,
 * brain/wiki/sources/2026-12-17-kernaanbod-en-finit-os-verduidelijkingen-karel.md).
 * Prijs (Karel 24/12, chat met Alex): "vanaf 3950 en 395/maand ma ik zou mss da maandelijkse er niet bijdoen";
 * "Laat sales de indexering en de maandelijkse fee uitleggen". Geldig tot 15 januari: Alex vroeg het, Karel "is goed".
 *
 * Regels: niets verzinnen, geen gedachtestreepjes, geen uitroeptekens, geen hype.
 * Het eerste gesprek duurt 60 minuten. De knop heet overal "Boek een conversatie" (Alex 25/11).
 */

import { HUB, type HubTekst } from "@/components/hub/copy";

export const EJ_PRIJS = { opstart: "€3.950", tot: "15 januari" };

export const EJ: HubTekst = {
  ...HUB,
  metaTitel: "Nog budget over voor 2026? Start in januari met AI die werkt zoals jij",
  metaBeschrijving:
    "Voor zaakvoerders en management van kmo's. Een company brain dat je mails, bestanden en programma's kent en werkt zoals jouw bedrijf werkt. Eindejaarsprijs: opstart vanaf €3.950, geldig tot 15 januari.",

  // Hero: de kop is de haak van de advertentie, zodat wie klikt meteen herkent waar hij is.
  kop: { voor: "Heb je nog", accent: "budget\u00A0over", na: "voor 2026?" },
  haak: "In 2027 zijn er twee soorten bedrijven: die met AI, en die zonder.",
  // Elke zin begint op een nieuwe regel (Alex 24/12): twee stukken, elk als blok (zie eindejaar.css).
  sub: [
    "ChatGPT is handig, maar het neemt geen echt werk over.",
    "Een **company\u00A0brain** wel: met de kennis van je eigen bedrijf, en zoals **jullie** het doen.",
  ],
  naarVideo: "Bekijk deze video om te weten of het iets voor jou is.",

  // Onder de video, boven de knop: de eindejaarsprijs (Alex 24/12) en de start in januari.
  onderVideo: [
    `Eindejaarsprijs: opstart vanaf ${EJ_PRIJS.opstart}, geldig tot ${EJ_PRIJS.tot}.`,
    "Wil je vanaf februari al werkende AI-agents?",
  ],

  formulier: {
    ...HUB.formulier,
    berichtKop: "Antwoorden uit het formulier op de eindejaarspagina:",
    // Geen "binnen de 24 uur" tijdens de feestdagen, en geen urgentiezin zonder feit (nazicht 24/12).
    uitleg: "Eerst vier korte vragen. Bij de laatste laat je je gegevens achter, en dan nemen we binnen één werkdag contact met je op.",
    bedankt: "Bedankt{naam}. We nemen binnen één werkdag contact met je op om je conversatie in te plannen.",
    venster: {
      ...HUB.formulier.venster,
      sub: "We nemen binnen één werkdag contact met je op om je conversatie in te plannen.",
      urgentie: "Wil je in januari starten? Hou je telefoon bij de hand, dan plannen we het gesprek meteen in.",
    },
  },

  twijfels: {
    titel: { voor: "Voor je een conversatie boekt, wil je waarschijnlijk", accent: "eerlijke antwoorden." },
    intro: "Je hebt AI al de mist zien ingaan. Dit zijn de vragen die we het vaakst horen.",
    lijst: [
      {
        vraag: "Wat is de investering?",
        antwoord: `Een eenmalige opstart vanaf ${EJ_PRIJS.opstart}, de eindejaarsprijs, geldig tot ${EJ_PRIJS.tot}. Daarna betaal je een licentie per maand, met een jaarcontract. Wat die kost, hangt af van het aantal gebruikers: dat overlopen we samen in het gesprek. Je krijgt een gratis analyse door onze experts.`,
      },
      {
        vraag: "Wat krijg ik precies?",
        antwoord:
          "Een company brain: alles over hoe je bedrijf werkt, op één plek, zodat AI ermee kan werken. We koppelen tot vijf van je programma's, zoals je mailbox, agenda, drive, klantenbestand en boekhoudprogramma, en ook je Excels. Meer kan, op offerte. Je mails worden in je eigen mailbox gesorteerd, en voor de soorten mails die jij kiest staat er een conceptantwoord klaar. Je praat ermee via de webapp of via Telegram, op je computer of je gsm.",
      },
      {
        vraag: "Hoe snel werkt het?",
        antwoord:
          "Reken op ongeveer twee weken vanaf de start, als we de toegangen en de info op tijd krijgen. Van jou en je team vragen we samen ongeveer 16 uur, verdeeld over iedereen. Het technische werk doen wij.",
      },
      {
        vraag: "Doet AI dan dingen zonder dat ik het weet?",
        antwoord:
          "Nee. Standaard bereidt AI het werk voor en keur jij het goed. Wat het in elk programma mag doen, stellen we samen in bij de start. Later kan je zelf meer laten doen, taak per taak.",
      },
      {
        vraag: "We gebruiken ChatGPT al. Waarom hebben we dit dan nodig?",
        antwoord:
          "ChatGPT kent uit zichzelf je prijzen, je klanten en je uitzonderingen niet, en het zit niet in je mailbox of je drive. Een company brain wel. Je hebt er ook geen eigen abonnement op ChatGPT of Claude meer voor nodig.",
      },
      {
        vraag: "We hebben al software die werkt. Moeten we die vervangen?",
        antwoord: "Nee. We koppelen wat je al hebt. Kan een programma niet gekoppeld worden, dan bekijken we samen wat het beste is.",
      },
      {
        vraag: "Wat met mijn gegevens?",
        antwoord:
          "Elke omgeving is afgesloten: de kennis van jouw bedrijf wordt nooit gedeeld met andere klanten. Per rol, per onderwerp of per map bepaal je wie wat ziet. Je gegevens gebruiken we nooit om AI te trainen en we hergebruiken ze nergens anders.",
      },
      {
        vraag: "Wat met mijn medewerkers?",
        antwoord:
          "Wij praten over groeien zonder dat je evenveel extra mensen moet aanwerven, nooit over mensen ontslaan. Je team doet mee aan de opstart, zodat hun kennis mee in het brein zit.",
      },
      {
        vraag: "Kan dit wachten tot na de feestdagen?",
        antwoord:
          "Dat kan. Maar wie nu een gesprek boekt, kan als eerste in januari starten. Een drukke start van het jaar is meestal net het moment waarop je het het hardst nodig hebt.",
      },
      {
        vraag: "Ik ben niet technisch.",
        antwoord: "Dat hoeft ook niet. Jij vertelt hoe je bedrijf werkt en geeft ons toegang tot je programma's. Het technische werk doen wij.",
      },
      {
        vraag: "We zijn hier te klein voor.",
        antwoord:
          "Misschien. Is er geen echte nood, dan zeggen we je dat eerlijk, in plaats van je iets te verkopen. Na een uur weet je het.",
      },
    ],
  },

  voorWie: {
    titel: { voor: "We zeggen je liever nee dan", accent: "je tijd te verspillen." },
    wel: {
      titel: "Dit is voor jou als:",
      items: [
        "Je zaakvoerder bent of in het management van een kmo zit.",
        "Je team elke dag tijd verliest aan mails, bestanden zoeken en opvolging.",
        "Er te veel afhangt van jou of van één sleutelpersoon.",
        "Je nog budget hebt en in januari wil starten.",
        "Je AI wil die je kennis gebruikt en het werk voorbereidt, terwijl jij beslist.",
      ],
    },
    niet: {
      titel: "Dit is niet voor jou als:",
      items: [
        "Je een knop wil die alles vanzelf doet. Die bestaat niet.",
        "Je geen 16 uur wil vrijmaken, verdeeld over jou en je team.",
        "Er vandaag geen echte pijn is. In dat geval zeggen we je dat eerlijk.",
      ],
    },
  },
};
