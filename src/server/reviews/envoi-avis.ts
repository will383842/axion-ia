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

import type { GabaritAvis } from "@/lib/reviews/demandes-avis";

/**
 * Les SEULS gabarits que ce lot met en file. `avis-refuse` et `avis-publie` en sont absents :
 * leurs émetteurs sont aux lots L6/L11.
 */
const GABARITS_EMIS: ReadonlySet<string> = new Set([
  "apporteur-demande-avis",
  "avis-demande-client",
]);

export type StatutEnvoiAvis = "envoye" | "retenu" | "gare" | "echec";

export interface DemandeEnvoiAvis {
  gabarit: GabaritAvis;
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
