/**
 * Challenges d'apporteurs — ce qu'un apporteur a déjà pu VOIR d'un challenge (fiche CH-17).
 *
 * Plus un challenge a été vu, moins on peut le changer. Une seule fonction pure le dit, pour le
 * serveur comme pour la console. Aucune base ici.
 */
import { jourParisDe, ouvertureReglement, type StatutChallenge } from "./challenge-regles";

export type EtatVisibilite = "brouillon" | "publie_non_vu" | "annonce";

export interface FaitsVisibilite {
  statut: StatutChallenge;
  /** « AAAA-MM-JJ » du premier jour. */
  debutLe: string;
  annonceDecision: string | null;
  annonceTermineeAt: Date | null;
  /** Lignes d'envoi de l'annonce déjà écrites. */
  annonces: number;
  primes: number;
}

/**
 * `annonce` dès qu'UN fait est vrai : le 20 du mois qui précède le début est atteint (règlement et
 * encart « À venir » ouverts, début et publication tardive compris), un e-mail est parti, ou une
 * prime existe. Un challenge archivé est rangé avec les annoncés : il ne se modifie plus.
 */
export function etatVisibiliteChallenge(c: FaitsVisibilite, maintenant: Date): EtatVisibilite {
  if (c.statut === "brouillon") return "brouillon";
  if (
    c.statut !== "publie" ||
    jourParisDe(maintenant) >= ouvertureReglement(c.debutLe) ||
    c.annonceDecision === "envoyee" ||
    c.annonceTermineeAt !== null ||
    c.annonces > 0 ||
    c.primes > 0
  )
    return "annonce";
  return "publie_non_vu";
}

export const MESSAGES_GESTE = {
  inconnu: "Challenge inconnu.",
  eteint: "Les challenges à plusieurs niveaux sont éteints.",
  annonce:
    "Ce challenge a déjà pu être vu : il ne peut plus être modifié, dépublié ni remplacé. Seule une amélioration pour tous reste possible.",
  pas_publie: "Ce geste ne concerne qu'un challenge publié.",
  archive: "Ce challenge est archivé : il ne se modifie plus.",
  modifie: "Ce challenge vient d'être modifié : rechargez la page et relisez-le.",
  visible_aussitot:
    "Avec ces dates, le challenge serait visible des apporteurs tout de suite : cochez la case pour le confirmer.",
  plusieurs_niveaux: "Ce challenge a plusieurs niveaux : modifiez-le avec ses niveaux.",
  echec: "Geste impossible pour le moment. Réessayez.",
} as const;

export type CodeGeste = keyof typeof MESSAGES_GESTE;
