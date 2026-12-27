/**
 * Avenant 2.8 (PR 2512, lot S2) — règles PURES de l'acceptation.
 *
 * ⚠️ Module pur, sans import serveur : il est lu par le composant client (les cases de
 * l'article 7) ET par la fonction serveur, qui revérifie tout. Le navigateur ne décide
 * jamais seul.
 *
 * Les deux cases reprennent MOT POUR MOT l'article 7 de l'avenant validé : la première
 * atteste la lecture du résumé des changements (y compris ce qui est moins favorable),
 * la seconde l'acceptation de l'avenant n° 1 et de la version 2.8 du contrat, annexes
 * comprises. Elles sont obligatoires pour accepter.
 */

import { numeroDeVersionCible } from "./noms-pieces";

/** Les 2 cases de l'article 7 de l'avenant, dans l'ordre. */
export const CASES_AVENANT = [
  {
    cle: "avenant_lu_moins_favorable",
    texte: "J'ai lu le résumé des changements, y compris ce qui m'est moins favorable",
  },
  {
    cle: "avenant_accepte_2_8",
    texte: "J'accepte l'avenant n° 1 et la version 2.8 du contrat, annexes comprises",
  },
] as const;

export type CleCaseAvenant = (typeof CASES_AVENANT)[number]["cle"];

export const CLES_CASES_AVENANT: readonly CleCaseAvenant[] = CASES_AVENANT.map((c) => c.cle);

/** Ne garde que les clés connues, dans l'ordre de l'avenant, sans doublon. */
export function casesConnuesAvenant(cochees: readonly string[]): CleCaseAvenant[] {
  const s = new Set(cochees);
  return CASES_AVENANT.filter((c) => s.has(c.cle)).map((c) => c.cle);
}

/** Les 2 cases sont-elles toutes cochées ? */
export function casesCompletesAvenant(cochees: readonly string[]): boolean {
  return casesConnuesAvenant(cochees).length === CASES_AVENANT.length;
}

/**
 * Une case d'acceptation de l'avenant n° 2 (`CASES_AVENANT_2_11`, `texte-avenant-2-11.ts`). La liste est passée par
 * le serveur à l'écran : ce module reste pur et léger (le composant client n'importe pas le texte de l'avenant).
 */
export interface CaseAvenantListe {
  readonly cle: string;
  readonly libelle: string;
  readonly obligatoire: boolean;
}

/** Ne garde que les clés de `liste`, dans son ordre, sans doublon. */
export function casesConnuesDe(
  liste: readonly CaseAvenantListe[],
  cochees: readonly string[],
): string[] {
  const s = new Set(cochees);
  return liste.filter((c) => s.has(c.cle)).map((c) => c.cle);
}

/** Toutes les cases OBLIGATOIRES de `liste` sont-elles cochées ? (une case facultative ne compte jamais) */
export function obligatoiresCochees(
  liste: readonly CaseAvenantListe[],
  cochees: readonly string[],
): boolean {
  const s = new Set(cochees);
  return liste.every((c) => !c.obligatoire || s.has(c.cle));
}

/** Chaque case de `liste`, son libellé EXACT et sa valeur (cochée ou non), pour la preuve. */
export function detailDesCases(
  liste: readonly CaseAvenantListe[],
  cochees: readonly string[],
): { cle: string; libelle: string; obligatoire: boolean; cochee: boolean }[] {
  const s = new Set(cochees);
  return liste.map((c) => ({
    cle: c.cle,
    libelle: c.libelle,
    obligatoire: c.obligatoire,
    cochee: s.has(c.cle),
  }));
}

/** La preuve d'acceptation rangée dans `ApporteurAvenant.preuve` (IP hachée, navigateur, cases, horodatage). */
export interface PreuveAvenant {
  /** Les cases cochées (clés, dans l'ordre de l'avenant) : les 2 de l'avenant n° 1, ou celles du n° 2. */
  cases: string[];
  /**
   * Avenant n° 2 seulement : CHAQUE case (cochée ou non), son libellé exact et sa valeur. Absent pour le n° 1
   * (preuves d'avant inchangées).
   */
  casesDetail?: { cle: string; libelle: string; obligatoire: boolean; cochee: boolean }[];
  /** Empreinte de l'IP (`hashIp`), jamais l'IP en clair. */
  ipHash: string | null;
  /** Navigateur résumé (« Chrome sur Android »), jamais l'agent complet. */
  navigateur: string | null;
  /** Instant de l'acceptation, ISO 8601 (UTC). */
  accepteAt: string;
  /** SHA-256 du MODÈLE d'avenant stocké en base (`ApporteurAvenant.texteAvenant`). */
  texteAvenantSha256: string;
  /**
   * Le texte de l'avenant REMPLI au nom de l'apporteur (date d'acceptation incluse), figé au
   * moment du clic. Il est conservé dans la preuve JSON : aucune colonne supplémentaire.
   */
  texteRempli: string;
  /** SHA-256 du `texteRempli` ci-dessus, distinct de l'empreinte du modèle. */
  texteRempliSha256: string;
  /** SHA-256 du texte de la version du contrat acceptée (2.8), ou du MODÈLE 2.11 pour l'avenant n° 2. */
  texteContratSha256: string;
  /**
   * Avenant n° 2 seulement : le contrat 2.11 REMPLI au nom de l'apporteur (sans champ `{{…}}`, date du clic comprise),
   * figé au clic à côté de l'empreinte du modèle. Absent (preuves d'avant, avenant n° 1) : le PDF joint est celui
   * d'avant.
   */
  contratRempli?: string;
  /** SHA-256 de `contratRempli`. */
  contratRempliSha256?: string;
  /** Avenant n° 4 seulement : la fiche des commissions jointe (annexe 1 bis), figée au clic. */
  ficheCommissions?: { cle: string; sha256: string };
  /** Version que l'apporteur quitte (celle qu'il a signée). */
  versionDepart: string;
  /** Version qu'il accepte. */
  versionCible: string;
}

export type RefusAvenant =
  | "non_signe"
  | "rien_a_accepter"
  | "cases"
  | "cases_2_11"
  | "texte_modifie"
  | "fiche_absente"
  | "statut_final"
  | "dossier_incomplet"
  | "entreprise_inactive";

export const LIBELLE_REFUS_AVENANT: Readonly<Record<RefusAvenant, string>> = {
  non_signe: "Cette page est réservée aux apporteurs dont le contrat est signé.",
  rien_a_accepter: "Aucune mise à jour de contrat ne vous est actuellement proposée.",
  cases: "Cochez les deux cases avant d'accepter.",
  cases_2_11: "Cochez les trois cases obligatoires avant d'accepter.",
  texte_modifie:
    "Le texte de l'avenant ou du contrat a été mis à jour depuis l'affichage de cette page. Rechargez la page, relisez-le, puis acceptez.",
  fiche_absente:
    "Cette mise à jour ne peut pas être acceptée pour le moment : un document joint n'est pas disponible. Nous sommes prévenus. Réessayez plus tard.",
  statut_final: "Vous avez déjà répondu à cette mise à jour de contrat.",
  dossier_incomplet: "Votre dossier est incomplet, écrivez-nous.",
  entreprise_inactive:
    "Cette mise à jour ne peut pas être acceptée pour le moment. Écrivez-nous, nous regardons votre dossier avec vous.",
};

/** Clé R2 du PDF de l'avenant accepté (comme `cleContratApporteur`, avec l'horodatage pour qu'une course n'écrase pas la bonne preuve). */
export function cleAvenantApporteur(
  apporteurId: string,
  sha256: string,
  at: Date,
  /** « 2.11 », « 2.12 » ou « 2.13 » : clé `avenant-<version>-…`. Absent : la clé du n° 1. Inconnue : erreur. */
  versionCible?: string,
): string {
  const v = versionCible ?? "2.8";
  numeroDeVersionCible(v);
  return `apporteurs/${apporteurId}/avenant-${v}-${at.getTime()}-${sha256.slice(0, 8)}.pdf`;
}
