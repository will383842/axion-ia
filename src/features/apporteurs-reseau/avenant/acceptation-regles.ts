/**
 * Avenant 2.8 (#2512, lot S2) — règles PURES de l'acceptation.
 *
 * ⚠️ Module pur, sans import serveur : il est lu par le composant client (les cases de
 * l'article 7) ET par la fonction serveur, qui revérifie tout. Le navigateur ne décide
 * jamais seul.
 *
 * Les deux cases reprennent l'article 7 du contrat version 2.8 (données personnelles),
 * dont l'avenant modifie l'article 7.2 (information de la personne concernée dans le
 * premier message qui lui est adressé). Elles sont obligatoires pour accepter.
 */

/** Les 2 cases de l'article 7, dans l'ordre du contrat. */
export const CASES_AVENANT = [
  {
    cle: "art_7_premier_message",
    texte:
      "J'accepte que la personne dont je transmets les coordonnées soit informée du traitement de ses données dans le premier message qui lui est adressé (article 7.2 du contrat version 2.8).",
  },
  {
    cle: "art_7_donnees",
    texte: "J'accepte l'article 7 du contrat version 2.8 (données personnelles).",
  },
] as const;

export type CleCaseAvenant = (typeof CASES_AVENANT)[number]["cle"];

export const CLES_CASES_AVENANT: readonly CleCaseAvenant[] = CASES_AVENANT.map((c) => c.cle);

/** Ne garde que les clés connues, dans l'ordre du contrat, sans doublon. */
export function casesConnuesAvenant(cochees: readonly string[]): CleCaseAvenant[] {
  const s = new Set(cochees);
  return CASES_AVENANT.filter((c) => s.has(c.cle)).map((c) => c.cle);
}

/** Les 2 cases sont-elles toutes cochées ? */
export function casesCompletesAvenant(cochees: readonly string[]): boolean {
  return casesConnuesAvenant(cochees).length === CASES_AVENANT.length;
}

/** La preuve d'acceptation rangée dans `ApporteurAvenant.preuve` (IP hachée, navigateur, cases, horodatage). */
export interface PreuveAvenant {
  /** Les 2 cases cochées (clés, dans l'ordre du contrat). */
  cases: CleCaseAvenant[];
  /** Empreinte de l'IP (`hashIp`), jamais l'IP en clair. */
  ipHash: string | null;
  /** Navigateur résumé (« Chrome sur Android »), jamais l'agent complet. */
  navigateur: string | null;
  /** Instant de l'acceptation, ISO 8601 (UTC). */
  accepteAt: string;
  /** SHA-256 du texte de l'avenant accepté. */
  texteAvenantSha256: string;
  /** Version que l'apporteur quitte (celle qu'il a signée). */
  versionDepart: string;
  /** Version qu'il accepte. */
  versionCible: string;
}

export type RefusAvenant =
  | "non_signe"
  | "rien_a_accepter"
  | "cases"
  | "texte_modifie"
  | "statut_final";

export const LIBELLE_REFUS_AVENANT: Readonly<Record<RefusAvenant, string>> = {
  non_signe: "Cette page est réservée aux apporteurs dont le contrat est signé.",
  rien_a_accepter: "Aucune mise à jour de contrat ne vous est actuellement proposée.",
  cases: "Cochez les deux cases avant d'accepter.",
  texte_modifie:
    "L'avenant a été mis à jour depuis l'affichage de cette page. Rechargez la page, relisez-le, puis acceptez.",
  statut_final: "Vous avez déjà répondu à cette mise à jour de contrat.",
};

/** Clé R2 du PDF de l'avenant accepté (comme `cleContratApporteur`, avec l'horodatage pour qu'une course n'écrase pas la bonne preuve). */
export function cleAvenantApporteur(apporteurId: string, sha256: string, at: Date): string {
  return `apporteurs/${apporteurId}/avenant-2.8-${at.getTime()}-${sha256.slice(0, 8)}.pdf`;
}
