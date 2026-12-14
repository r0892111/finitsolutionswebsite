/**
 * GET /api/vsl-cijfers?dagen=30  met header x-hub-sleutel  (via de redirect in netlify.toml)
 *
 * De kijkbeurten, de anonieme bezoeken aan de hub (sinds 3/12), de paden door de stapformulieren (sinds 7/12)
 * en de bezoeken aan de promptpagina's uit de Instagram-DM (lijst `prompts`, sinds 14/12)
 * van de gekozen periode (zonder id) voor de interne pagina
 * /hub/cijfers/. De pagina rekent zelf de retentie, de afhaakpunten en de filters
 * uit. Het resultaat blijft 5 minuten bewaard onder "cache/<dagen>" (&vers=1 slaat
 * dat over), zodat herladen niet telkens alle kijkbeurten opnieuw leest.
 *
 * Afgeschermd met een geheime sleutel uit Netlify: HUB_CIJFERS_SLEUTEL, die de pagina
 * in de header x-hub-sleutel meestuurt (niet in de link: die komt in logs). Zonder
 * die variabele is de functie dicht.
 *
 * DELETE met dezelfde sleutel wist alles in de store: kijkbeurten, formuliermerkjes en
 * cache (knop "Alle kijkcijfers wissen" op de pagina, Alex 20/11). Geeft het aantal
 * gewiste kijkbeurten terug.
 *
 * Nieuwe functievorm (export default), zodat het verse lezen (consistency "strong") werkt.
 */
import { timingSafeEqual } from "node:crypto";
import { DAG, kijkStore, type Bezoek, type Bezoekrij, type Kijkbeurt, type Kijkrij, type Pad, type Padrij, type PromptBezoek, type PromptRij } from "../../lib/vsl-meting-opslag";

const HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const CACHE_MS = 5 * 60 * 1000;
const TEGELIJK = 25;
const PERIODES = [7, 30, 90, 365];

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

function zelfde(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export default async (req: Request) => {
  if (req.method !== "GET" && req.method !== "DELETE") return json(405, { error: "method_not_allowed" });

  const geheim = process.env.HUB_CIJFERS_SLEUTEL;
  if (!geheim) return json(503, { error: "niet_ingesteld" });
  const gegeven = req.headers.get("x-hub-sleutel") ?? "";
  if (!gegeven || !zelfde(gegeven, geheim)) return json(401, { error: "verkeerde_sleutel" });

  if (req.method === "DELETE") {
    try {
      const store = kijkStore();
      // Eerst alle sleutels, dan wissen: niet wissen terwijl we nog door de lijst bladeren.
      const sleutels: string[] = [];
      for await (const pagina of store.list({ paginate: true })) pagina.blobs.forEach((b) => sleutels.push(b.key));
      for (let i = 0; i < sleutels.length; i += TEGELIJK) await Promise.all(sleutels.slice(i, i + TEGELIJK).map((k) => store.delete(k)));
      const gewist = sleutels.filter((k) => DAG.test(k.slice(0, 10)) && k[10] === "/").length;
      console.log("vsl-cijfers: store gewist", gewist, "kijkbeurten,", sleutels.length, "sleutels");
      return json(200, { gewist, sleutels: sleutels.length });
    } catch (e) {
      console.error("vsl-cijfers: wissen mislukt", e instanceof Error ? e.name : "");
      return json(502, { error: "opslag" });
    }
  }

  const q = new URL(req.url).searchParams;
  const dagen = PERIODES.includes(Number(q.get("dagen"))) ? Number(q.get("dagen")) : 30;
  const vanaf = new Date(Date.now() - (dagen - 1) * 864e5).toISOString().slice(0, 10);

  try {
    const store = kijkStore();
    const cacheSleutel = `cache/${dagen}`;
    if (q.get("vers") !== "1") {
      const cache = (await store.get(cacheSleutel, { type: "json" })) as { t: number; rijen: Kijkrij[]; bezoeken?: Bezoekrij[]; paden?: Padrij[]; prompts?: PromptRij[] } | null;
      // Een cache van vóór de formulierpaden (7/12) of de promptpagina (14/12) heeft geen `paden` of `prompts`: dan opnieuw lezen in plaats van "geen".
      if (cache && Array.isArray(cache.paden) && Array.isArray(cache.prompts) && Date.now() - cache.t < CACHE_MS)
        return json(200, { rijen: cache.rijen, bezoeken: cache.bezoeken ?? [], paden: cache.paden, prompts: cache.prompts, cache: true });
    }

    // Kijkbeurten "JJJJ-MM-DD/<id>" vanaf de eerste dag van de periode, en de
    // formuliermerkjes "formulier/JJJJ-MM-DD/<id>".
    const sleutels: string[] = [];
    const bezoekSleutels: string[] = [];
    const padSleutels: string[] = [];
    const promptSleutels: string[] = [];
    const formulieren = new Set<string>();
    for await (const pagina of store.list({ paginate: true })) {
      for (const b of pagina.blobs) {
        if (b.key.startsWith("formulier/")) {
          formulieren.add(b.key.slice("formulier/".length));
          continue;
        }
        if (b.key.startsWith("bezoek/")) {
          const d = b.key.slice(7, 17);
          if (DAG.test(d) && d >= vanaf) bezoekSleutels.push(b.key);
          continue;
        }
        if (b.key.startsWith("pad/")) {
          const d = b.key.slice(4, 14);
          if (DAG.test(d) && d >= vanaf) padSleutels.push(b.key);
          continue;
        }
        if (b.key.startsWith("prompt/")) {
          const d = b.key.slice(7, 17);
          if (DAG.test(d) && d >= vanaf) promptSleutels.push(b.key);
          continue;
        }
        const dag = b.key.slice(0, 10);
        if (DAG.test(dag) && b.key[10] === "/" && dag >= vanaf) sleutels.push(b.key);
      }
    }

    const rijen: Kijkrij[] = [];
    for (let i = 0; i < sleutels.length; i += TEGELIJK) {
      const stuk = await Promise.all(
        sleutels.slice(i, i + TEGELIJK).map(async (k) => {
          const w = (await store.get(k, { type: "json" })) as Kijkbeurt | null;
          return w ? { ...w, dag: k.slice(0, 10), formulier: formulieren.has(k) } : null;
        })
      );
      stuk.forEach((r) => r && rijen.push(r));
    }

    const bezoeken: Bezoekrij[] = [];
    for (let i = 0; i < bezoekSleutels.length; i += TEGELIJK) {
      const stuk = await Promise.all(
        bezoekSleutels.slice(i, i + TEGELIJK).map(async (k) => {
          const w = (await store.get(k, { type: "json" })) as Bezoek | null;
          return w ? { ...w, dag: k.slice(7, 17) } : null;
        })
      );
      stuk.forEach((r) => r && bezoeken.push(r));
    }

    // De paden door de stapformulieren (formulier-pad, sinds 7/12), zonder id.
    const paden: Padrij[] = [];
    for (let i = 0; i < padSleutels.length; i += TEGELIJK) {
      const stuk = await Promise.all(
        padSleutels.slice(i, i + TEGELIJK).map(async (k) => {
          const w = (await store.get(k, { type: "json" })) as Pad | null;
          return w ? { ...w, dag: k.slice(4, 14) } : null;
        })
      );
      stuk.forEach((r) => r && paden.push(r));
    }

    // De bezoeken aan de promptpagina's uit de DM (prompt-bezoek, sinds 14/12), zonder id en zonder contactnummer.
    const prompts: PromptRij[] = [];
    for (let i = 0; i < promptSleutels.length; i += TEGELIJK) {
      const stuk = await Promise.all(
        promptSleutels.slice(i, i + TEGELIJK).map(async (k) => {
          const w = (await store.get(k, { type: "json" })) as PromptBezoek | null;
          if (!w) return null;
          // Het contactnummer (bestaat enkel met de schakelaar PROMPT_MC_GEDRAG) gaat nooit mee in deze lijst.
          const { mc: _mc, ...zonderMc } = w;
          return { ...zonderMc, dag: k.slice(7, 17) };
        })
      );
      stuk.forEach((r) => r && prompts.push(r));
    }

    await store.setJSON(cacheSleutel, { t: Date.now(), rijen, bezoeken, paden, prompts });
    return json(200, { rijen, bezoeken, paden, prompts, cache: false });
  } catch (e) {
    console.error("vsl-cijfers: lezen mislukt", e instanceof Error ? e.name : "");
    return json(502, { error: "opslag" });
  }
};
