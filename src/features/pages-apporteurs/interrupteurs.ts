/**
 * Interrupteurs des pages de recrutement d'apporteurs : constantes de construction (aucune variable d'environnement,
 * aucun cookie). Première ouverture : treize pages. Ouvrir une page = une PR qui passe les trois niveaux à vrai, sur décision de la direction.
 * Une page est ouverte si : général vrai, famille vraie, sujet dans la liste, contenu valide, droit vérifié si [D],
 * trois cas publiés si métier (voir `publication.ts`).
 */
import type { Famille } from "./types";

export const PAGES_APPORTEURS_ALLUMEES: boolean = true;

export const FAMILLES_ALLUMEES: Readonly<Record<Famille, boolean>> = {
  argent: true,
  guide: true,
  question: true,
  comparatif: false,
  sommaire: true,
  profil: true,
  metier: false,
  situation: false,
};

export const PAGES_OUVERTES: ReadonlyArray<string> = [
  "combien-gagne-un-apporteur-d-affaires",
  "offre-apporteur-d-affaires-independant",
  "comment-fonctionne-l-apport-d-affaires",
  "siren-apporteur-d-affaires",
  "commercial-independant-apporteur-d-affaires",
  "retraite-apporteur-d-affaires",
  "questions-apporteur-d-affaires",
  "consultant-apporteur-d-affaires",
  "prestataire-informatique-apporteur-d-affaires",
  "club-d-affaires-apporteur-d-affaires",
  "qui-peut-devenir-apporteur-d-affaires",
  "simulateur-commission-apporteur-d-affaires",
  "la-journee-ia-ce-que-vous-recommandez",
];

/** Lu AVEC `COMMISSIONS_PUBLIQUES_AFFICHEES` : l'un des deux éteint, aucun montant. */
export const MONTANTS_AFFICHES: boolean = true;

export interface RelectureDroit {
  slug: string;
  date: string;
  relecteurs: readonly [string, string];
}

/** Inscrit par les deux relecteurs seulement. Une page [D] absente d'ici ne peut pas s'ouvrir. */
export const DROIT_VERIFIE: ReadonlyArray<RelectureDroit> = [
  {
    slug: "siren-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "retraite-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "consultant-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "simulateur-commission-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
];
