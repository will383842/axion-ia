/**
 * Interrupteurs des pages de recrutement d'apporteurs : constantes de construction (aucune variable d'environnement,
 * aucun cookie). Première ouverture : treize pages, puis la page artisan, ouverte seule. Ouvrir une page = une PR qui passe les trois niveaux à vrai, sur décision de la direction.
 * Une page est ouverte si : général vrai, famille vraie, sujet dans la liste, contenu valide, droit vérifié si [D],
 * trois cas publiés si métier (voir `publication.ts`).
 */
import type { Famille } from "./types";

export const PAGES_APPORTEURS_ALLUMEES: boolean = true;

export const FAMILLES_ALLUMEES: Readonly<Record<Famille, boolean>> = {
  argent: true,
  guide: true,
  question: true,
  comparatif: true,
  sommaire: true,
  profil: true,
  metier: true,
  situation: true,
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
  "artisan-apporteur-d-affaires",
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
    slug: "etudiant-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["Relecture Opus", "Seconde lecture de la source"],
  },
  {
    slug: "teleprospecteur-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["Relecture Opus", "Seconde lecture de la source"],
  },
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
  {
    slug: "apporteur-d-affaires-definition",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "vdi-ou-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "agent-commercial-ou-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "vivre-de-l-apport-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "courtier-assurance-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "salarie-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "commercial-salarie-ou-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "creer-une-micro-entreprise-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "facturer-une-commission-d-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "contrat-apporteur-d-affaires-clause-par-clause",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "glossaire-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-cabinet-dentaire",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-cabinet-d-avocats",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-viticulteur",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-aide-a-domicile",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-cooperative-agricole",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-mairie",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "fonctionnaire-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "code-ape-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "demandeur-d-emploi-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "vrp-ou-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "impot-sur-les-commissions-d-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "assurance-et-responsabilite-apporteur-d-affaires",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "parler-de-l-offre-sur-les-reseaux-sociaux",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-1", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-etude-notariale",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-3", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-association",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-3", "relecture-droit-2"],
  },
  {
    slug: "accord-du-dirigeant-avant-de-donner-son-contact",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-3", "relecture-droit-2"],
  },
  {
    slug: "recommander-la-journee-ia-federation",
    date: "2026-12-27",
    relecteurs: ["relecture-droit-3", "relecture-droit-2"],
  },
  {
    slug: "artisan-apporteur-d-affaires",
    date: "2026-12-30",
    relecteurs: ["Relecture Opus", "Seconde relecture Opus de la source"],
  },
  {
    slug: "primes-et-challenges-apporteur-d-affaires",
    date: "2026-12-31",
    relecteurs: ["Relecture Opus", "Seconde relecture Sonnet de la source"],
  },
];
