/**
 * Chargé avant les essais de `essais-postgres.mjs` (`NODE_OPTIONS=--import`) : tout `fetch` vers
 * l'extérieur échoue, comme un service en panne. Sans cela, un essai lit le vrai registre public des
 * entreprises et son résultat change avec lui. Un essai qui pose son propre `fetch` n'est pas gêné.
 */
const reel = globalThis.fetch;

globalThis.fetch = async (cible, options) => {
  const { hostname } = new URL(cible instanceof Request ? cible.url : String(cible));
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return reel(cible, options);
  throw new TypeError(`Réseau extérieur coupé pendant les essais : ${hostname}`);
};
