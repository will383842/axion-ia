/**
 * Les questions de « Ma page » que le modèle de rédaction reçoit, et celles qui ne lui sont JAMAIS envoyées.
 * Aucune liste recopiée : tout se déduit de `SECTIONS_PAGE` et du questionnaire v2.
 */
import {
  ORDRE_AFFICHAGE_MA_PAGE_V2,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
} from "@/lib/equipe/donnees/questionnaires";
import {
  CHOIX_REDACTION,
  IDS_CHOIX_REDACTION,
  choixDesReponses,
  type IdChoixRedaction,
} from "@/lib/equipe/donnees/choix-redaction";
import { questionsAmeliorables } from "@/lib/equipe/sections-page";

/** Identifiant de question de `SECTIONS_PAGE` (même sens que dans le module des textes). */
export type IdQuestion = string;

export interface QuestionEnvoyee {
  id: IdQuestion;
  libelle: string;
  max: number;
}

/** Dans l'ordre de la page ; libellé et longueur lus dans le questionnaire v2. */
export function questionsEnvoyeesAuModele(): ReadonlyArray<QuestionEnvoyee> {
  const ameliorables = new Set(questionsAmeliorables());
  const parId = new Map(
    [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].map((q) => [q.id, q] as const),
  );
  const r: QuestionEnvoyee[] = [];
  for (const id of ORDRE_AFFICHAGE_MA_PAGE_V2) {
    if (!ameliorables.has(id)) continue;
    const q = parId.get(id);
    if (!q) throw new Error(`question v2 absente du questionnaire : ${id}`);
    r.push({ id, libelle: q.libelle, max: q.max });
  }
  return r;
}

/**
 * Ne vont jamais au modèle : périodes, noms de secteur, phrases de terrain (recopiées telles quelles),
 * langues, réseaux, prénom, lieu, choix d'affichage de la ville, toute coordonnée.
 */
export const JAMAIS_AU_MODELE: readonly string[] = [
  "etape_1_periode",
  "etape_2_periode",
  "etape_3_periode",
  "etape_4_periode",
  "secteur_1_nom",
  "secteur_2_nom",
  "secteur_3_nom",
  "secteur_4_nom",
  "secteur_5_nom",
  "terrain_phrase",
  "terrain_temps_perdu",
  "terrain_comprendre",
  "langues",
  "reseaux",
  "prenom",
  "presenteeComme",
  "lieu",
  "afficherVille",
  "email",
  "telephone",
  "adresse",
  "linkedin",
  "site",
  // Lot 2b : les choix cliqués passent par le bloc <choix> (listes fermées), jamais comme section à réécrire.
  ...IDS_CHOIX_REDACTION,
];

export function estJamaisAuModele(id: string): boolean {
  return JAMAIS_AU_MODELE.includes(id) || /_periode$/.test(id) || id.startsWith("terrain_");
}

export interface ChoixEnvoye {
  id: IdChoixRedaction;
  /** Phrase-faits (« la personne accompagne le plus souvent : … »), écrite par nous. */
  intitule: string;
  choix: string[];
}

const INTITULES_CHOIX: Record<IdChoixRedaction, string> = {
  types_entreprises: "la personne accompagne le plus souvent",
  qualites: "la personne met en avant",
  facon_travailler: "la personne travaille",
};

/** Les choix cochés (liste fermée, valeurs de la liste seulement) à envoyer comme faits au rédacteur. */
export function choixEnvoyesAuModele(reponses: Record<string, string>): ChoixEnvoye[] {
  const coches = choixDesReponses(reponses);
  return IDS_CHOIX_REDACTION.flatMap((id) => {
    const choix = coches[id];
    return choix && choix.length > 0 && CHOIX_REDACTION[id]
      ? [{ id, intitule: INTITULES_CHOIX[id], choix }]
      : [];
  });
}
