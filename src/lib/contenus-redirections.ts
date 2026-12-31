// Anciens écrans du générateur → pages de la console contenus (`/fr/<préfixe>/contenus…`).
// Module PUR (seul import : `liens.ts`, lui-même pur) : compatible runtime edge (src/proxy.ts).
//
// Pourquoi dans le proxy : sous les `loading.tsx` de la console, une redirection émise par la page
// part APRÈS l'ancien squelette (même raison que `visibilite-redirections.ts`).
//
// - `?ancien=1` garde l'ancien écran (les sessions de travail, les gestes non repris).
// - Une page d'arrivée n'est listée que si elle existe.
// - Jamais `content-gen/pilotage` ni `content-gen/keyword-tracking` (écran « Visibilité »).
// - Les écrans techniques (détail d'une génération, réglages fins, villes…) ne bougent pas.
import {
  cleFiche,
  lienCampagne,
  lienConsole,
  lienFiche,
  lienReglage,
  type PageReglage,
} from "../features/console-contenus/liens";

const ECHAPPE = /[.*+?^${}()|[\]\\]/g;
const ID = "[A-Za-z0-9_-]{1,64}";

const LISTES_CAMPAGNES = new Set(["coverage", "campaigns", "geo/batches", "geo/history"]);
/** Toutes les anciennes portes de création : AVANT le motif `coverage/<id>`. */
const CREATIONS = new Set(["campaigns/new", "coverage/new", "coverage/presets", "geo/batches/new"]);

const REGLAGES: ReadonlyArray<readonly [RegExp, PageReglage]> = [
  [/^(?:plan-365|costs)$/, "rythme"],
  [new RegExp(`^rss(?:/${ID})?$`), "sources"],
  [/^rss\/import$/, "sources"],
  [/^hero-images$/, "photos"],
  [new RegExp(`^kb-readonly(?:/${ID})?$`), "connaissances"],
  [/^settings\/banned-phrases$/, "phrases"],
];

const FICHE_CAMPAGNE = new RegExp(`^(?:coverage|geo/batches)/(${ID})$`);
const RELECTURE = new RegExp(`^review-queue/(${ID})$`);
const EDITION = new RegExp(`^publications/(${ID})/edit$`);

/**
 * `content-gen/jobs` ne bouge que pour la demande « les échecs » (cloche, Telegram), sans autre
 * filtre : la liste technique, filtrée ou paginée, reste celle qu'elle était.
 */
function demandeLesEchecs(recherche: URLSearchParams): boolean {
  const filtres = [...recherche].filter(([cle, valeur]) => cle !== "_rsc" && valeur !== "");
  const [seul] = filtres;
  if (filtres.length !== 1 || !seul) return false;
  return (
    (seul[0] === "echecs" && seul[1] === "recents") ||
    (seul[0] === "status" && seul[1] === "failed")
  );
}

function destination(p: string, reste: string, recherche: URLSearchParams): string | null {
  if (reste === "") return lienConsole(p, "accueil");
  if (LISTES_CAMPAGNES.has(reste)) return lienConsole(p, "campagnes");
  if (CREATIONS.has(reste)) return lienConsole(p, "campagnes", { nouvelle: 1 }, "nouvelle");
  const campagne = FICHE_CAMPAGNE.exec(reste)?.[1];
  if (campagne) {
    return lienCampagne(p, campagne, {
      ajouter: recherche.get("ajouter") ?? undefined,
      ajoute: recherche.get("ajoute") ?? undefined,
    });
  }
  if (reste === "review-queue") return lienConsole(p, "relire");
  const relecture = RELECTURE.exec(reste)?.[1];
  if (relecture) return `${lienConsole(p, "accueil")}/relecture/${relecture}`;
  if (reste === "publications" || reste === "publications-status") return lienConsole(p, "publies");
  const article = EDITION.exec(reste)?.[1];
  if (article) return lienFiche(p, cleFiche("a", article));
  if (reste === "settings/kill-switch") return lienConsole(p, "reglages");
  if (reste === "jobs") {
    return demandeLesEchecs(recherche) ? lienConsole(p, "relire", undefined, "en-panne") : null;
  }
  const reglage = REGLAGES.find(([motif]) => motif.test(reste))?.[1];
  return reglage ? lienReglage(p, reglage) : null;
}

/**
 * Destination (chemin, requête, ancre) d'un ancien écran du générateur, ou `null`.
 * La console contenus étant en français seulement, `/en/…` arrive directement sur `/fr/…`.
 * @param pathname chemin reçu, ex. `/fr/<préfixe>/content-gen/coverage`
 * @param recherche paramètres de l'adresse reçue
 * @param adminSegment préfixe de la console (variable `ADMIN_URL_PREFIX`)
 */
export function cheminContenus(
  pathname: string,
  recherche: URLSearchParams,
  adminSegment: string,
): string | null {
  const m = new RegExp(
    `^/(?:fr|en)/${adminSegment.replace(ECHAPPE, "\\$&")}/content-gen(?:/(.*?))?/?$`,
  ).exec(pathname);
  if (!m || recherche.get("ancien") === "1") return null;
  return destination(adminSegment, m[1] ?? "", recherche);
}
