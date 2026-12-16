/**
 * Adaptateur d'envoi des e-mails du chantier « Avis » (lot L8) : l'UNIQUE endroit qui touche la file.
 *
 * Statuts rendus (le service décide quoi faire de chacun) :
 *   · `envoye`  — la tâche est en file ;
 *   · `retenu`  — la liste de suppression / l'opposition a retenu l'envoi : légitime, NE PAS réessayer ;
 *   · `gare`    — la corbeille de validation l'a gardé : CONTRAIRE à la décision de Will (C10, envoi
 *                 automatique). Signe que la ligne `outbox-policy` n'est pas posée ; à signaler, jamais réessayé ;
 *   · `echec`   — rien n'est parti (file absente, `BULLMQ_DISABLED`, erreur) : réessayable.
 *
 * Jamais `exigerValidation`. Aucune donnée de personne au journal.
 */

import {
  GABARIT_AVIS_PUBLIE,
  GABARIT_AVIS_REFUSE,
  type GabaritAvis,
} from "@/lib/reviews/demandes-avis";

/**
 * Les SEULS gabarits que ce lot met en file : les deux demandes, `avis-refuse` (L11) et
 * `avis-publie` (M23, L16 : émis seulement derrière l'interrupteur `avis.publication.notifier`).
 */
const GABARITS_EMIS: ReadonlySet<string> = new Set([
  "apporteur-demande-avis",
  "avis-demande-client",
  "avis-refuse",
  "avis-publie",
]);

export type StatutEnvoiAvis = "envoye" | "retenu" | "gare" | "echec";

export interface DemandeEnvoiAvis {
  gabarit: GabaritAvis | typeof GABARIT_AVIS_REFUSE | typeof GABARIT_AVIS_PUBLIE;
  to: string;
  payload: Record<string, unknown>;
  jobId: string;
  /** Identifiant de l'invitation (traçabilité `EmailLog`). */
  entityId: string;
}

export type EnvoyerEmailAvis = (d: DemandeEnvoiAvis) => Promise<StatutEnvoiAvis>;

export const envoyerEmailAvis: EnvoyerEmailAvis = async (d) => {
  if (!GABARITS_EMIS.has(d.gabarit)) return "echec";
  try {
    const { enqueueEmail } = await import("@/server/queue/queues");
    const r = await enqueueEmail(d.gabarit, d.to, "fr", d.payload, {
      jobId: d.jobId,
      entityType: "review_invitation",
      entityId: d.entityId,
    });
    if (r.enqueued) return "envoye";
    if (r.garePourValidation) return "gare";
    if (r.retenu) return "retenu";
    return "echec";
  } catch (err) {
    console.error("[avis] mise en file en échec :", err instanceof Error ? err.name : "inconnue");
    return "echec";
  }
};

// ─── Interface utilisée par la modération (lot L11) ────────────────────────────────────────────
// Le service des demandes (`invitations.ts`) enfile directement par `envoyerEmailAvis`. Seul le
// refus d'un avis passe par ce port, pour que les tests de modération gardent une couture.

export type IssueEnvoiAvis = "mis_en_file" | "retenu" | "non_branche";

export interface RefusAvisAEnvoyer {
  readonly avisId: string;
  readonly publicCible: "client" | "collaborateur";
  readonly destinataire: string;
  readonly prenom: string | null;
  /** Code de la liste fermée (`MOTIFS_REFUS`). */
  readonly motif: string;
  /** Texte du motif en clair (informatif ; le gabarit le recalcule depuis le code). */
  readonly motifLibelle: string;
  /** Lien pour redéposer un avis (clients) ; `null` sinon. */
  readonly lienRedepot: string | null;
  readonly jobId: string;
}

export interface EnvoiAvisPort {
  refusAvis(d: RefusAvisAEnvoyer): Promise<IssueEnvoiAvis>;
}

/**
 * Branchement réel : `avis-refuse` (transactionnel, automatique, jamais de corbeille) par la file.
 * `envoye` → `mis_en_file` ; `gare`/`retenu` → `retenu` (rien à réessayer) ; `echec` → `non_branche`
 * (l'appelant ne pose pas la preuve d'information et la console le montre « pas encore »).
 * N'est JAMAIS le port par défaut : il n'est atteint qu'à travers `ENVOI_AVIS_SOUS_INTERRUPTEUR`.
 * Sans file (`BULLMQ_DISABLED`, build) rien ne part non plus.
 */
export const ENVOI_AVIS_REEL: EnvoiAvisPort = {
  async refusAvis(d) {
    const statut = await envoyerEmailAvis({
      gabarit: GABARIT_AVIS_REFUSE,
      to: d.destinataire,
      jobId: d.jobId,
      entityId: d.avisId,
      payload: {
        prenom: d.prenom ?? "",
        motif: d.motif,
        publicCible: d.publicCible,
        ...(d.lienRedepot ? { lien: d.lienRedepot } : {}),
      },
    });
    if (statut === "envoye") return "mis_en_file";
    if (statut === "echec") return "non_branche";
    return "retenu";
  },
};

/** Clé `SiteSetting` (booléen) de l'interrupteur d'information des auteurs d'avis refusés. */
export const CLE_INTERRUPTEUR_REFUS = "avis.refus.notifier";

/** Port INERTE : n'enfile rien, ne touche aucune file. */
export const PORT_INERTE: EnvoiAvisPort = {
  async refusAvis() {
    return "non_branche";
  },
};

/**
 * Port par défaut : l'envoi réel n'a lieu QUE si l'interrupteur `avis.refus.notifier` vaut `true`.
 * Éteint par défaut ; toute lecture absente, non booléenne ou en erreur = ÉTEINT (jamais d'envoi dans le doute).
 */
export const ENVOI_AVIS_SOUS_INTERRUPTEUR: EnvoiAvisPort = {
  async refusAvis(d) {
    let allume = false;
    try {
      const { prisma } = await import("@/lib/prisma");
      const ligne = await prisma.siteSetting.findUnique({
        where: { key: CLE_INTERRUPTEUR_REFUS },
        select: { value: true },
      });
      allume = ligne?.value === true;
    } catch {
      allume = false;
    }
    return allume ? ENVOI_AVIS_REEL.refusAvis(d) : PORT_INERTE.refusAvis(d);
  },
};

let courant: EnvoiAvisPort = ENVOI_AVIS_SOUS_INTERRUPTEUR;

export function brancherEnvoiAvis(port: EnvoiAvisPort): void {
  courant = port;
}

export function envoiAvis(): EnvoiAvisPort {
  return courant;
}

/** Pour les tests : retour au port par défaut (sous interrupteur, éteint). */
export function debrancherEnvoiAvis(): void {
  courant = ENVOI_AVIS_SOUS_INTERRUPTEUR;
}
