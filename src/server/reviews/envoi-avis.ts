/**
 * INTERFACE D'ENVOI DES E-MAILS D'AVIS — la frontière entre les lots L9/L10/L11 et le lot L8.
 *
 * Le lot L8 (autre routine, branche `feat/avis-l8`) possède la file d'envoi, les gabarits
 * (`apporteur-demande-avis`, `avis-demande-client`, `avis-refuse`), `queues.ts` et la politique
 * d'envoi. Ce fichier ne touche à rien de cela : il définit ce que les lots L9-L11 ATTENDENT
 * de L8, et un branchement par défaut qui n'envoie RIEN.
 *
 * Contrat pour L8 (à reprendre tel quel dans son adaptateur) :
 *   - `demanderAvis` met UN e-mail en file, avec `jobId` pour clé d'idempotence (rejouer le
 *     même `jobId` ne doit jamais produire un second e-mail) et rend :
 *       "mis_en_file"  → le job est accepté (l'appelant pose `envoyee_at` / `relance_at`) ;
 *       "retenu"       → refusé volontairement (opposition, rebond, adresse retenue) : l'appelant
 *                        ne pose rien et ne réessaie pas ;
 *       "non_branche"  → aucun adaptateur (cas par défaut) : l'appelant ne pose rien.
 *     Toute autre issue = exception ; l'appelant l'attrape (échec doux).
 *   - gabarit « demande » collaborateur : `apporteur-demande-avis` (envoi AUTOMATIQUE, famille
 *     apporteur). Client : `avis-demande-client` (envoi AUTOMATIQUE, SANS corbeille de validation,
 *     décision de Will, plan §7 C10 ; sollicitation soumise à opposition, M06).
 *   - gabarit « refus » : `avis-refuse` (transactionnel, automatique).
 *   - chaque charge porte `gabaritRepli` (plan §3.2) ; le choix du gabarit de repli est à L8.
 *   - le lien est déjà signé et complet : L8 ne reconstruit jamais de jeton.
 *   - AUCUNE donnée de personne dans le journal.
 *
 * Branchement : L8 appelle `brancherEnvoiAvis(adaptateur)` au démarrage (worker et app),
 * ou remplace `envoiAvis()`. Tant que ce n'est pas fait, `non_branche` : aucun e-mail réel.
 */

export type IssueEnvoiAvis = "mis_en_file" | "retenu" | "non_branche";

export interface DemandeAvisAEnvoyer {
  readonly invitationId: string;
  readonly publicCible: "client" | "collaborateur";
  /** Gabarit applicatif de la demande (`apporteur-demande-avis` | `avis-demande-client`). */
  readonly gabarit: string;
  readonly etape: "demande" | "relance";
  /** Adresse en clair, le temps de l'envoi seulement ; jamais journalisée. */
  readonly destinataire: string;
  readonly prenom: string | null;
  /** Lien complet à jeton. */
  readonly lien: string;
  readonly offre: string | null;
  readonly role: string | null;
  readonly jobId: string;
}

export interface RefusAvisAEnvoyer {
  readonly avisId: string;
  readonly publicCible: "client" | "collaborateur";
  readonly destinataire: string;
  readonly prenom: string | null;
  /** Code de la liste fermée (`MOTIFS_REFUS`). */
  readonly motif: string;
  /** Texte du motif en clair, tel que l'auteur le lit. */
  readonly motifLibelle: string;
  /** Lien pour redéposer un avis (clients) ; `null` sinon. */
  readonly lienRedepot: string | null;
  readonly jobId: string;
}

export interface EnvoiAvisPort {
  demanderAvis(d: DemandeAvisAEnvoyer): Promise<IssueEnvoiAvis>;
  refusAvis(d: RefusAvisAEnvoyer): Promise<IssueEnvoiAvis>;
}

/** Branchement par défaut : n'envoie rien. */
export const ENVOI_AVIS_NON_BRANCHE: EnvoiAvisPort = {
  demanderAvis: async () => "non_branche",
  refusAvis: async () => "non_branche",
};

let courant: EnvoiAvisPort = ENVOI_AVIS_NON_BRANCHE;

export function brancherEnvoiAvis(port: EnvoiAvisPort): void {
  courant = port;
}

export function envoiAvis(): EnvoiAvisPort {
  return courant;
}

/** Pour les tests : retour au branchement par défaut. */
export function debrancherEnvoiAvis(): void {
  courant = ENVOI_AVIS_NON_BRANCHE;
}
