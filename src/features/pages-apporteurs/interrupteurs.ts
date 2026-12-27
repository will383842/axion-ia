/**
 * Interrupteurs des pages de recrutement d'apporteurs : constantes de construction (aucune variable d'environnement,
 * aucun cookie). TOUT EST ÉTEINT. Ouvrir une page = une PR qui passe les trois niveaux à vrai, sur décision de la direction.
 * Une page est ouverte si : général vrai, famille vraie, sujet dans la liste, contenu valide, droit vérifié si [D],
 * trois cas publiés si métier (voir `publication.ts`).
 */
import type { Famille } from "./types";

export const PAGES_APPORTEURS_ALLUMEES: boolean = false;

export const FAMILLES_ALLUMEES: Readonly<Record<Famille, boolean>> = {
  argent: false,
  guide: false,
  question: false,
  comparatif: false,
  sommaire: false,
  profil: false,
  metier: false,
  situation: false,
};

export const PAGES_OUVERTES: ReadonlyArray<string> = [];

/** Lu AVEC `COMMISSIONS_PUBLIQUES_AFFICHEES` : l'un des deux éteint, aucun montant. */
export const MONTANTS_AFFICHES: boolean = true;

export interface RelectureDroit {
  slug: string;
  date: string;
  relecteurs: readonly [string, string];
}

/** Inscrit par les deux relecteurs seulement. Une page [D] absente d'ici ne peut pas s'ouvrir. */
export const DROIT_VERIFIE: ReadonlyArray<RelectureDroit> = [];
