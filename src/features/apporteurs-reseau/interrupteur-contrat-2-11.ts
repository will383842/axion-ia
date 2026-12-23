/**
 * Interrupteur du contrat 2.11 et sa garde (la notice publique des personnes présentées annonce « trois ans »).
 *
 * Module LÉGER, séparé du texte du contrat (`contrat-v2-11.ts`, qui le ré-exporte) : les règles d'attribution et le
 * dépôt des avenants le lisent sans charger le texte du contrat. Aucun changement de comportement.
 */
import { LEGAL_PAGES } from "@/content/legal";

const ANCRE_RUBRIQUE_PERSONNES_PRESENTEES = "personnes-presentees-par-un-apporteur";
const DUREE_ECRITE_DANS_LA_RUBRIQUE = "trois ans à compter de";

/** Corps de la rubrique publique « personnes présentées par un apporteur » (la première rencontrée est la française). */
export function corpsRubriquePersonnesPresentees(): string {
  const trouves: string[] = [];
  const parcourir = (n: unknown): void => {
    if (Array.isArray(n)) n.forEach(parcourir);
    else if (n && typeof n === "object") {
      const o = n as Record<string, unknown>;
      if (o.anchor === ANCRE_RUBRIQUE_PERSONNES_PRESENTEES && typeof o.body === "string")
        trouves.push(o.body);
      Object.values(o).forEach(parcourir);
    }
  };
  parcourir(LEGAL_PAGES);
  return trouves[0] ?? "";
}

/** Vrai si la rubrique publique des personnes présentées annonce la durée de la 2.11 (article 7.2). */
export function noticePorteTroisAns(): boolean {
  return corpsRubriquePersonnesPresentees().includes(DUREE_ECRITE_DANS_LA_RUBRIQUE);
}

/**
 * Interrupteur du contrat 2.11 : allumé SEULEMENT par la valeur exacte « true » ET si la notice publique des
 * personnes présentées annonce déjà la durée de trois ans (la garde est dans le code : en production la variable
 * se pose hors dépôt, aucun test de fichier ne la voit).
 */
export function contrat2_11Actif(env: Record<string, string | undefined> = process.env): boolean {
  return env.APPORTEURS_CONTRAT_2_11 === "true" && noticePorteTroisAns();
}
