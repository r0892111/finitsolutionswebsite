/**
 * De link voor de kolom "Page" in Tuesday. Hij komt uit de browser en is dus niet te vertrouwen:
 * alleen een adres op onze eigen site mag erin, en dan in zijn opgekuiste vorm.
 * Geen Node-code hier: de browser (lib/herkomst.ts) gebruikt `zonderKlikIds` ook.
 */

// Onze site en de previews van Netlify. Geen localhost: wie in het CRM op zo'n link klikt,
// opent iets op zijn eigen computer.
const EIGEN_HOST = /^((www\.)?finitsolutions\.be|([a-z0-9-]+--)?zesty-caramel-102bbb\.netlify\.app)$/;

/** De klik-id's van Meta, Google en andere advertentienetwerken: lang, per bezoeker uniek, en ze zeggen niets over de advertentie. */
const KLIK_IDS = ["fbclid", "gclid", "gbraid", "wbraid", "dclid", "msclkid", "ttclid", "twclid", "li_fat_id"];

/** Dezelfde link zonder klik-id's. Een ongeldige link komt ongewijzigd terug. */
export function zonderKlikIds(href: string): string {
  try {
    const u = new URL(href);
    if (!KLIK_IDS.some((k) => u.searchParams.has(k))) return href;
    for (const k of KLIK_IDS) u.searchParams.delete(k);
    return u.href;
  } catch {
    return href;
  }
}

/**
 * Het adres zoals `URL` het leest (dus zonder tabs of regeleinden, met < > " gecodeerd), zonder
 * klik-id's en hooguit 500 tekens. Alles wat niet op onze eigen site staat, geeft "".
 */
export function eigenPagina(url: string): string {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || !EIGEN_HOST.test(u.hostname) || u.username || u.password) return "";
    for (const k of KLIK_IDS) u.searchParams.delete(k);
    return u.href.slice(0, 500);
  } catch {
    return "";
  }
}
