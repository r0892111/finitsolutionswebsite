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
 * Een tweede keer hetzelfde id overschrijft gewoon (telt één keer).
 */
import { DAG, UUID, dagMagNieuw, kijkStore, type Bezoek } from "../../lib/vsl-meting-opslag";

function leeg(status: number) {
  return new Response(null, { status });
}

/** Adnaam of campagnenaam uit de link: letters, cijfers, - _ . / en spaties, max. 80 tekens. */
function naam(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/[^A-Za-z0-9_. /-]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return s || null;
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

  const bezoek: Bezoek = {
    bron: schoon(body.bron, 40) || "direct",
    reel: schoon(body.reel, 12).toUpperCase() || null,
    apparaat,
    taal: body.taal === "en" ? "en" : "nl",
    ad: naam(body.ad),
    campagne: naam(body.campagne),
    tijd: new Date().toISOString(),
  };
  try {
    await kijkStore().setJSON(`bezoek/${dag}/${id}`, bezoek);
    return leeg(204);
  } catch (e) {
    console.error("hub-bezoek: opslaan mislukt", e instanceof Error ? e.name : "");
    return leeg(502);
  }
};
