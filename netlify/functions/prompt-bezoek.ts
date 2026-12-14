/**
 * POST /api/prompt-bezoek  (via de redirect in netlify.toml)
 *
 * Eén anonieme rij per bezoek aan een promptpagina uit de Instagram-DM (/p/brein/), zonder cookie
 * (lib/prompt-meting.ts, Alex 14/12): de pagina ging open, echt bezoek, hoe ver gescrold, hoelang in
 * beeld, prompt gezien en gekopieerd, pdf, knop naar de video of het formulier, video, formulier.
 * Zo zien we in Tuesday per reel hoeveel mensen uit de DM de prompt echt openden en kopieerden, en
 * hoeveel doorgingen naar de video en het formulier. Alleen tellers: geen tekst, geen IP-adres, geen
 * user-agent, en we loggen de inhoud niet.
 *
 * Het contactnummer van ManyChat (`mc`) wordt hier WEGGEGOOID, tenzij PROMPT_MC_GEDRAG=1 in Netlify staat.
 * Die schakelaar staat uit: gedrag per persoon volgen vraagt eerst Alex' ja en een aangepaste
 * privacyverklaring (zie lib/prompt-meting.ts).
 *
 * Opslag: store van de kijkmeting, sleutel "prompt/JJJJ-MM-DD/<id>" (lib/vsl-meting-opslag.ts). Elke melding
 * van hetzelfde id werkt hetzelfde bezoek bij en kan alleen verder gaan (hoogste teller, ja blijft ja):
 * een late of dubbele melding maakt niets ongedaan. Herkomst en toestel blijven die van de eerste melding.
 */
import { DAG, UUID, dagMagNieuw, kijkStore, type PromptBezoek } from "../../lib/vsl-meting-opslag";
import { linkNaam } from "../../lib/linknaam";
import { mcNetjes } from "../../lib/dm-contact";

/** De promptpagina's die mogen melden. Een nieuwe pagina = hier een naam erbij. */
const PAGINAS = ["brein"];
const MANIEREN = ["boven", "onder", "selectie"] as const;
const DOELEN = ["video", "formulier"] as const;
const MAX_TIJD_S = 4 * 3600;

function leeg(status: number) {
  return new Response(null, { status });
}

function schoon(v: unknown, max: number): string {
  return typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, max) : "";
}

function geheel(v: unknown, max: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0;
}

function uitLijst<T extends string>(v: unknown, lijst: readonly T[]): T | null {
  return typeof v === "string" && (lijst as readonly string[]).includes(v) ? (v as T) : null;
}

/** De nieuwe rij uit de melding en wat er al stond.. */
function voegSamen(oud: PromptBezoek | null, body: Record<string, unknown>, pagina: string, apparaat: "gsm" | "desktop", nu: string, metMc: boolean): PromptBezoek {
  const kopies = Math.max(oud?.kopies ?? 0, geheel(body.kopies, 50));
  const video = typeof body.video === "number" && Number.isFinite(body.video) ? geheel(body.video, 100) : null;
  const mc = metMc ? oud?.mc || mcNetjes(body.mc) : "";
  return {
    pagina: oud?.pagina ?? pagina,
    bron: oud?.bron ?? (schoon(body.bron, 40) || "direct"),
    reel: oud ? oud.reel : schoon(body.reel, 12).toUpperCase() || null,
    via: oud ? oud.via : schoon(body.via, 12) || null,
    apparaat: oud?.apparaat ?? apparaat,
    inapp: oud?.inapp ?? body.inapp === true,
    ad: oud ? oud.ad : linkNaam(body.ad),
    campagne: oud ? oud.campagne : linkNaam(body.campagne),
    echt: oud?.echt === true || body.echt === true,
    scroll: Math.max(oud?.scroll ?? 0, geheel(body.scroll, 100)),
    tijd_s: Math.max(oud?.tijd_s ?? 0, geheel(body.tijd_s, MAX_TIJD_S)),
    prompt_gezien: oud?.prompt_gezien === true || body.prompt_gezien === true,
    prompt_einde: oud?.prompt_einde === true || body.prompt_einde === true,
    kopies,
    kopie_manier: oud?.kopie_manier ?? (kopies > 0 ? uitLijst(body.kopie_manier, MANIEREN) : null),
    kopie_na_s: oud?.kopie_na_s ?? (kopies > 0 && typeof body.kopie_na_s === "number" ? geheel(body.kopie_na_s, MAX_TIJD_S) : null),
    kopie_mislukt: oud?.kopie_mislukt === true || body.kopie_mislukt === true,
    pdf: oud?.pdf === true || body.pdf === true,
    cta: oud?.cta ?? uitLijst(body.cta, DOELEN),
    video_gestart: oud?.video_gestart === true || body.video_gestart === true,
    video: video === null ? oud?.video ?? null : Math.max(oud?.video ?? 0, video),
    form_gezien: oud?.form_gezien === true || body.form_gezien === true,
    form_stap: Math.max(oud?.form_stap ?? 0, geheel(body.form_stap, 12)),
    form_verstuurd: oud?.form_verstuurd === true || body.form_verstuurd === true,
    terug: oud?.terug === true || body.terug === true,
    ...(mc ? { mc } : {}),
    tijd: oud?.tijd ?? nu,
    laatst: nu,
  };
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
  const pagina = uitLijst(body.pagina, PAGINAS);
  if (!id || !dag || !apparaat || !pagina || !dagMagNieuw(dag)) return leeg(400);

  const store = kijkStore();
  const sleutel = `prompt/${dag}/${id}`;
  let oud: PromptBezoek | null = null;
  try {
    oud = (await store.get(sleutel, { type: "json" })) as PromptBezoek | null;
  } catch {
    oud = null;
  }
  const rij = voegSamen(oud, body, pagina, apparaat, new Date().toISOString(), process.env.PROMPT_MC_GEDRAG === "1");
  try {
    await store.setJSON(sleutel, rij);
    return leeg(204);
  } catch (e) {
    console.error("prompt-bezoek: opslaan mislukt", e instanceof Error ? e.name : "");
    return leeg(502);
  }
};
