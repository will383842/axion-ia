/**
 * Budget d'exploration gaspillé (lot 26). Module PUR.
 *
 * Gaspillé = un passage de Googlebot vérifié sur une adresse qui ne mérite pas d'être explorée :
 * `/api`, `/_next/data`, la console admin, `/en/*` (redirigé vers le français), une adresse à
 * paramètres, une ancienne adresse (redirection, 404, 410). Premier critère qui correspond.
 */
export type CategorieGaspillage =
  "api" | "next_data" | "admin" | "en" | "parametres" | "anciennes_adresses";

const ANCIENNES = new Set([301, 302, 307, 308, 404, 410]);

export function categorieGaspillage(
  chemin: string,
  code: number,
  avecParametres: boolean,
  segmentAdmin: string,
): CategorieGaspillage | null {
  const segs = (chemin.split(/[?#]/)[0] ?? "").split("/").filter((s) => s !== "");
  const [a, b] = segs;
  if (a === "api") return "api";
  if (a === "_next" && b === "data") return "next_data";
  if (segmentAdmin !== "" && (a === segmentAdmin || b === segmentAdmin)) return "admin";
  if (a === "en") return "en";
  if (avecParametres) return "parametres";
  if (ANCIENNES.has(code)) return "anciennes_adresses";
  return null;
}

export function partGaspillee(
  dossiers: ReadonlyArray<{ readonly passages: number; readonly gaspilles: number }>,
): number {
  const total = dossiers.reduce((s, d) => s + d.passages, 0);
  if (total <= 0) return 0;
  return dossiers.reduce((s, d) => s + d.gaspilles, 0) / total;
}

export const FENETRE_SANS_PASSAGE_JOURS = 28;

/**
 * Pages indexables sans passage vérifié depuis 28 jours. `vus` : chemin → dernier jour vu.
 * `null` (« non évaluable ») tant que l'historique conservé ne couvre pas 28 jours : sinon toute
 * page paraîtrait ignorée au premier passage.
 */
export function pagesSansPassage(
  indexables: readonly string[],
  vus: ReadonlyMap<string, string>,
  historiqueDepuis: string,
  aujourdhui: string,
): string[] | null {
  const j = (s: string) => Date.parse(`${s}T00:00:00Z`);
  const jour = 86_400_000;
  if (!Number.isFinite(j(historiqueDepuis)) || j(aujourdhui) - j(historiqueDepuis) < 28 * jour) {
    return null;
  }
  const limite = j(aujourdhui) - FENETRE_SANS_PASSAGE_JOURS * jour;
  return indexables.filter((p) => {
    const dernier = vus.get(p);
    return dernier === undefined || j(dernier) < limite;
  });
}
