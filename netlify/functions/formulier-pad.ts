/**
 * POST /api/formulier-pad  (via de redirect in netlify.toml)
 *
 * Het anonieme pad door een stapformulier (hub of cursus), zonder cookie (lib/formulier-pad.ts, Alex 7/12):
 *   { id, dag, formulier, bron, reel, apparaat, ad, campagne, gezien, stap, totaal, vragen, velden, fouten,
 *     verstuurd, cta, video, na_s, plek? }
 * Zo zien we in Tuesday bij welke vraag mensen afhaken, ook bij wie de cookiebanner negeert of weigert.
 * Alleen tellers en namen van velden: geen antwoorden, geen tekst, geen IP-adres, geen user-agent, en we
 * loggen de inhoud niet.
 *
 * Opslag: store van de kijkmeting, sleutel "pad/JJJJ-MM-DD/<id>" (lib/vsl-meting-opslag.ts). Elke melding
 * van hetzelfde id werkt hetzelfde pad bij en kan alleen verder gaan (verste stap, velden erbij, verstuurd
 * blijft verstuurd): een late of dubbele melding maakt niets ongedaan.
 */
import { DAG, UUID, dagMagNieuw, kijkStore, type Pad } from "../../lib/vsl-meting-opslag";
import { linkNaam } from "../../lib/linknaam";

const VELDEN = ["naam", "email", "telefoon", "website"];
const MAX_STAPPEN = 12;

function leeg(status: number) {
  return new Response(null, { status });
}

function schoon(v: unknown, max: number): string {
  return typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, max) : "";
}

function geheel(v: unknown, max: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0;
}

/** Alleen de bekende veldnamen, samen met wat er al stond, in vaste volgorde. */
function velden(nieuw: unknown, oud: string[] | undefined): string[] {
  const lijst = Array.isArray(nieuw) ? nieuw.filter((v): v is string => typeof v === "string") : [];
  return VELDEN.filter((v) => lijst.includes(v) || oud?.includes(v));
}

/** De korte namen van de vragen ("rol", "grootte", …): alleen kleine letters, cijfers en streepjes. */
function vragen(v: unknown): string[] {
  return Array.isArray(v) ? v.slice(0, MAX_STAPPEN).map((x) => schoon(x, 20)).filter(Boolean) : [];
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
  const formulier = body.formulier === "hub" ? "hub" : body.formulier === "cursus" ? "cursus" : null;
  if (!id || !dag || !apparaat || !formulier || !dagMagNieuw(dag)) return leeg(400);

  const store = kijkStore();
  const sleutel = `pad/${dag}/${id}`;
  let oud: Pad | null = null;
  try {
    oud = (await store.get(sleutel, { type: "json" })) as Pad | null;
  } catch {
    oud = null;
  }
  const nu = new Date().toISOString();
  const verstuurd = oud?.verstuurd === true || body.verstuurd === true;
  const video = typeof body.video === "number" && Number.isFinite(body.video) ? geheel(body.video, 100) : null;
  // Enkel als het formulier op een andere pagina staat dan zijn eigen (bv. "prompt-brein"); op de hub zelf blijft de rij zoals ze was.
  const plek = oud?.plek ?? schoon(body.plek, 24);
  const pad: Pad = {
    formulier: oud?.formulier ?? formulier,
    bron: oud?.bron ?? (schoon(body.bron, 40) || "direct"),
    reel: oud?.reel ?? (schoon(body.reel, 12).toUpperCase() || null),
    ...(plek ? { plek } : {}),
    apparaat: oud?.apparaat ?? apparaat,
    ad: oud?.ad ?? linkNaam(body.ad),
    campagne: oud?.campagne ?? linkNaam(body.campagne),
    gezien: oud?.gezien === true || body.gezien === true,
    stap: Math.max(oud?.stap ?? 0, geheel(body.stap, MAX_STAPPEN)),
    totaal: Math.max(oud?.totaal ?? 0, geheel(body.totaal, MAX_STAPPEN)),
    vragen: oud?.vragen?.length ? oud.vragen : vragen(body.vragen),
    velden: velden(body.velden, oud?.velden),
    fouten: velden(body.fouten, oud?.fouten),
    verstuurd,
    cta: oud?.cta === true || body.cta === true,
    video: video === null ? oud?.video ?? null : Math.max(oud?.video ?? 0, video),
    na_s: oud?.na_s ?? (verstuurd && typeof body.na_s === "number" ? geheel(body.na_s, 172800) : null),
    tijd: oud?.tijd ?? nu,
    laatst: nu,
  };
  try {
    await store.setJSON(sleutel, pad);
    return leeg(204);
  } catch (e) {
    console.error("formulier-pad: opslaan mislukt", e instanceof Error ? e.name : "");
    return leeg(502);
  }
};
