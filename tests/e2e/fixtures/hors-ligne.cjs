// Préchargé par le second serveur des essais (`visibilite-serveur.ts`) : tout `fetch` hors de la machine est
// refusé. Le build porte l'adresse du site réel, et l'environnement peut porter des clés de services payants.
const LOCAUX = new Set(["localhost", "127.0.0.1", "[::1]"]);
const reel = globalThis.fetch;

globalThis.fetch = async (entree, options) => {
  const url = new URL(entree instanceof Request ? entree.url : String(entree));
  if (/^https?:$/.test(url.protocol) && !LOCAUX.has(url.hostname)) {
    throw new Error(`essais : appel extérieur refusé (${url.hostname})`);
  }
  return reel(entree, options);
};
