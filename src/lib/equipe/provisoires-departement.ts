/**
 * Personnes arrivées récemment (page provisoire visible) dans un département : composition PURE.
 *
 * Le texte d'accord signé promet « sur la carte de France de l'équipe et sur la page de mon département »
 * (recette 3823, D3). Les points viennent de `listPointsProvisoires` : ils n'existent que si
 * `equipe.page_provisoire` ET `equipe.provisoire_sur_carte` sont allumés, et seulement pour une page visible.
 * Prénom et ville (seulement si la personne l'a choisie) : jamais de nom, de contact ni de photo.
 */
import type { PointCarteMembre } from "./collaborateurs";
import type { FicheProvisoirePublique } from "./provisoire-lecture";
import { codeDepartementNormal } from "./departements-limitrophes";

export interface ProvisoireDuDepartement {
  slug: string;
  prenom: string;
  /** La ville seulement si la personne l'a choisie ; sinon `null` (le département seul). */
  ville: string | null;
}

/** « Grenoble (38) » → « Grenoble ». */
function nomDeLaVille(label: string | null): string | null {
  const nom = (label ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  return nom || null;
}

export function provisoiresDuDepartement(
  points: ReadonlyArray<PointCarteMembre>,
  codeBrut: string,
): ProvisoireDuDepartement[] {
  const code = codeDepartementNormal(codeBrut);
  if (!code) return [];
  return points
    .filter((p) => codeDepartementNormal(p.departmentCode) === code)
    .map((p) => ({
      slug: p.slug,
      prenom: p.firstName,
      ville: p.afficherVille ? nomDeLaVille(p.locationLabel) : null,
    }))
    .sort((a, b) => a.prenom.localeCompare(b.prenom, "fr") || a.slug.localeCompare(b.slug));
}

/** Vrai si la page provisoire d'un point est encore dans ses 90 jours (même borne stricte que `etatPublic`). */
export function pointProvisoireEncoreValide(
  p: { provisoireJusquau?: string | undefined },
  maintenant: Date = new Date(),
): boolean {
  if (!p.provisoireJusquau) return true;
  return maintenant.getTime() <= new Date(p.provisoireJusquau).getTime();
}

/**
 * Pages génériques visibles d'un département, pour l'ItemList de sa page (LOCAL-4, 4.6). Les fiches viennent de
 * `listFichesProvisoires` : la MÊME lecture que le plan du site et la liste de la page Équipe, donc la même
 * règle de visibilité (`etatPublic`, interrupteur `equipe.page_provisoire`). Une page visible est indexable si
 * le coupe-circuit `equipe.pages_generiques_retirees` n'est pas allumé (voir `lireGeneriquesDuDepartement`), fiche locale ou non. Prénom seul, tri stable.
 */
export function generiquesDuDepartement(
  fiches: ReadonlyArray<Pick<FicheProvisoirePublique, "slug" | "prenom" | "departementCode">>,
  codeBrut: string,
): Array<{ slug: string; prenom: string }> {
  const code = codeDepartementNormal(codeBrut);
  if (!code) return [];
  return fiches
    .filter((f) => codeDepartementNormal(f.departementCode) === code)
    .map((f) => ({ slug: f.slug, prenom: f.prenom }))
    .sort((a, b) => a.prenom.localeCompare(b.prenom, "fr") || a.slug.localeCompare(b.slug));
}
