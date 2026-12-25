// Préchargé APRÈS `hors-ligne.cjs` par le banc des gestes (`visibilite-banc.ts`) : répond à la place du
// site public et des moteurs de recherche. Toute autre adresse retombe sur `hors-ligne.cjs`, qui refuse.
//   - site public : une adresse qui contient « disparu » est introuvable (404) ; les autres répondent 200,
//     indexables ; la liste des redirections est celle de CE serveur ;
//   - IndexNow : accepté après un court délai, et compté dans le journal du banc.
const { appendFileSync } = process.getBuiltinModule("node:fs");
const suite = globalThis.fetch;
const SITE = "axion-ia.com";
const MOTEURS = new Set(["api.indexnow.org", "www.bing.com"]);

globalThis.fetch = async (entree, options) => {
  const url = new URL(entree instanceof Request ? entree.url : String(entree));
  if (url.hostname === SITE) {
    if (url.pathname === "/api/interne/redirections") {
      return suite(`http://localhost:${process.env.PORT}${url.pathname}`, options);
    }
    if (url.pathname.includes("disparu")) return new Response("introuvable", { status: 404 });
    return new Response(
      `<html><head><link rel="canonical" href="${url.origin}${url.pathname}"></head><body>ok</body></html>`,
      { status: 200, headers: { "content-type": "text/html" } },
    );
  }
  if (MOTEURS.has(url.hostname) && url.pathname === "/indexnow") {
    appendFileSync(process.env.E2E_JOURNAL_EXTERIEUR, `${url.hostname}\n`);
    await new Promise((ok) => setTimeout(ok, 400));
    return new Response("", { status: 200 });
  }
  return suite(entree, options);
};
