/**
 * POST /api/hub-bezoek  (via de redirect in netlify.toml)
 *
 * Eén anoniem merkje per bezoek aan de hub, zonder cookie en zonder toestemming nodig:
 *   { id, dag, bron, reel, apparaat, taal, ad, campagne }
 * ad en campagne komen uit de link van de advertentie (utm_content, utm_campaign), niet uit de browser.
 * Zo zien we hoeveel mensen uit een advertentie de pagina echt haalden, ook als ze de
 * cookiebanner negeren of weigeren (Meta en Google zien die niet). Zelfde aanpak als de
 * kijkmeting (vsl-meting): het id is willekeurig en leeft alleen in het geheugen van de pagina.
 * Geen IP-adres, geen user-agent, geen link, en we loggen de inhoud niet.
 *
 * Opslag: store van de kijkmeting, sleutel "bezoek/JJJJ-MM-DD/<id>" (lib/vsl-meting-opslag.ts).
 * Een tweede keer hetzelfde id (herladen of taalwissel in hetzelfde tabblad, of het teken van leven) werkt
 * hetzelfde bezoek bij: het telt één keer. Sinds 4/12: `echt` = de bezoeker scrolde, tikte of had de pagina
 * 5 s in beeld (robots sturen niets meer). `tijd` blijft het eerste moment.
 */
import { DAG, UUID, dagMagNieuw, kijkStore, type Bezoek } from "../../lib/vsl-meting-opslag";
import { linkNaam } from "../../lib/linknaam";

function leeg(status: number) {
  return new Response(null, { status });
}


function schoon(v: unknown, max: number): string {
  return typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, max) : "";
}

export default async (req: Request) => {
  if (req.method !== "POST") return leeg(405);

  let body: Record<string, unknown>;
  try {
    body = JSON.parse((await req.text()) || "{}") as Record<string, unknown>;
  } catch {
    return leeg(400);
  }

  const id = typeof body.id === "string" && UUID.test(body.id) ? body.id.toLowerCase() : "";
  const dag = typeof body.dag === "string" && DAG.test(body.dag) ? body.dag : "";
  const apparaat = body.apparaat === "gsm" ? "gsm" : body.apparaat === "desktop" ? "desktop" : null;
  if (!id || !dag || !apparaat || !dagMagNieuw(dag)) return leeg(400);

  const store = kijkStore();
  const sleutel = `bezoek/${dag}/${id}`;
  let oud: Bezoek | null = null;
  try {
    oud = (await store.get(sleutel, { type: "json" })) as Bezoek | null;
  } catch {
    oud = null;
  }
  const bezoek: Bezoek = {
    bron: schoon(body.bron, 40) || "direct",
    reel: schoon(body.reel, 12).toUpperCase() || null,
    apparaat,
    taal: body.taal === "en" ? "en" : "nl",
    ad: oud?.ad ?? linkNaam(body.ad),
    campagne: oud?.campagne ?? linkNaam(body.campagne),
    echt: oud?.echt === true || body.echt === true,
    tijd: oud?.tijd ?? new Date().toISOString(),
  };
  try {
    await store.setJSON(sleutel, bezoek);
    return leeg(204);
  } catch (e) {
    console.error("hub-bezoek: opslaan mislukt", e instanceof Error ? e.name : "");
    return leeg(502);
  }
};
