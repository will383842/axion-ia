/** Les 27 pages de la vague 1 (plan 13, B.2). Les adresses sont figées ici. */
import type { EntreeRegistre, Famille } from "./types";

type Ligne = [
  numero: string,
  slug: string,
  famille: Famille,
  depuis: string,
  lot: 1 | 2,
  titre: string,
  droit?: "D",
];

/* prettier-ignore */
const LIGNES: ReadonlyArray<Ligne> = [
  ["1", "combien-gagne-un-apporteur-d-affaires", "argent", "aa-commission", 1, "Combien gagne un apporteur d'affaires chez Axion-IA.com ?"],
  ["61", "simulateur-commission-apporteur-d-affaires", "argent", "aa-simulateur", 1, "Simulateur de commissions d'apporteur d'affaires", "D"],
  ["3", "offre-apporteur-d-affaires-independant", "guide", "aa-offre", 1, "Offre d'apporteur d'affaires indépendant, partout en France"],
  ["4", "comment-fonctionne-l-apport-d-affaires", "guide", "aa-etapes", 1, "Comment fonctionne l'apport d'affaires chez Axion-IA.com ?"],
  ["63", "la-journee-ia-ce-que-vous-recommandez", "guide", "aa-journee-ia", 1, "La Journée IA : ce que vous recommandez"],
  ["2", "devenir-apporteur-d-affaires-dans-l-ia", "guide", "aa-ia", 2, "Devenir apporteur d'affaires dans l'IA"],
  ["5", "siren-apporteur-d-affaires", "question", "aa-statut", 1, "Faut-il un SIREN pour être apporteur d'affaires ?", "D"],
  ["12", "offre-apporteur-d-affaires-serieuse", "question", "aa-offre-serieuse", 2, "Une offre d'apporteur d'affaires est-elle sérieuse ?"],
  ["15", "apporteur-d-affaires-definition", "question", "aa-definition", 2, "Apporteur d'affaires : la définition", "D"],
  ["7", "vdi-ou-apporteur-d-affaires", "comparatif", "aa-vdi-comparatif", 2, "VDI ou apporteur d'affaires ?", "D"],
  ["13", "agent-commercial-ou-apporteur-d-affaires", "comparatif", "aa-agent-comparatif", 2, "Agent commercial ou apporteur d'affaires ?", "D"],
  ["14", "questions-apporteur-d-affaires", "sommaire", "aa-questions", 2, "Les questions sur l'apport d'affaires"],
  ["54", "qui-peut-devenir-apporteur-d-affaires", "sommaire", "aa-profils", 2, "Qui peut devenir apporteur d'affaires ?"],
  ["18", "situations-types-apporteur-d-affaires", "sommaire", "aa-situations", 2, "Situations types d'apporteurs d'affaires"],
  ["20", "consultant-apporteur-d-affaires", "profil", "aa-consultant", 1, "Consultant et apporteur d'affaires", "D"],
  ["21", "prestataire-informatique-apporteur-d-affaires", "profil", "aa-prestataire-informatique", 1, "Prestataire informatique et apporteur d'affaires"],
  ["22", "club-d-affaires-apporteur-d-affaires", "profil", "aa-club-affaires", 1, "Club d'affaires et apport d'affaires"],
  ["10", "commercial-independant-apporteur-d-affaires", "profil", "aa-commercial-independant", 1, "Commercial indépendant et apporteur d'affaires"],
  ["11", "retraite-apporteur-d-affaires", "profil", "aa-retraite", 1, "Retraité et apporteur d'affaires", "D"],
  ["45", "recommander-la-journee-ia-industriel", "metier", "aa-secteur-industrie", 2, "Recommander La Journée IA à un industriel"],
  ["47", "recommander-la-journee-ia-transporteur", "metier", "aa-secteur-transport", 2, "Recommander La Journée IA à un transporteur"],
  ["19a", "situation-type-commercial", "situation", "aa-situation-commercial", 2, "Situation type : un commercial présente un client"],
  ["19b", "situation-type-vdi", "situation", "aa-situation-vdi", 2, "Situation type : un VDI présente une entreprise"],
  ["19c", "situation-type-consultant", "situation", "aa-situation-consultant", 2, "Situation type : une consultante et son client"],
  ["19d", "situation-type-retraite", "situation", "aa-situation-retraite", 2, "Situation type : un retraité et son réseau"],
  ["19e", "situation-type-agent", "situation", "aa-situation-agent", 2, "Situation type : un agent commercial"],
  ["19f", "situation-type-club", "situation", "aa-situation-club", 2, "Situation type : un membre de club d'affaires"],
];

export const REGISTRE: ReadonlyArray<EntreeRegistre> = LIGNES.map(
  ([numero, slug, famille, depuis, lotDeSortie, titreDeTravail, d]) => ({
    numero,
    slug,
    famille,
    depuis,
    lotDeSortie,
    titreDeTravail,
    droit: d === "D",
  }),
);

/** Fichier du gabarit de chaque famille (`gabarits/<nom>.tsx`). Les lots 0b ajoutent les leurs. */
export const NOM_GABARIT: Readonly<Record<Famille, string>> = {
  argent: "Argent",
  guide: "Guide",
  question: "Question",
  comparatif: "Comparatif",
  sommaire: "Sommaire",
  profil: "Profil",
  metier: "Metier",
  situation: "Situation",
};

/** Pages qui n'ont plus d'objet sans montant affiché (plan 13, A.4). */
export const NUMEROS_QUI_EXIGENT_LES_MONTANTS: ReadonlySet<string> = new Set(["1", "61"]);

export function entreeParSlug(slug: string): EntreeRegistre | null {
  return REGISTRE.find((e) => e.slug === slug) ?? null;
}
