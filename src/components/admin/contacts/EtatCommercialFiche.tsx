// Pastille « Prospect / Client » de la fiche d'un message (lot L1a).
// Lecture seule : elle dit où en est la personne, elle ne change rien.
// Composant sans état, rendu côté serveur.

import { AdminBadge } from "@/components/admin/ui";
import { etatCommercial, PHRASE_DEVIENT_CLIENT } from "@/features/dossier-client/etat-commercial";
import type { ClientStatut } from "../../../../prisma/generated/client";
import { BoutonCreerFicheProspect } from "./BoutonCreerFicheProspect";

export type FicheEtat =
  | { type: "aucune" }
  | { type: "a-trancher"; nombre: number }
  | { type: "fiche"; id: string; raisonSociale: string; statut: ClientStatut };

export function EtatCommercialFiche({
  etat,
  adminPrefix,
  submissionId,
}: {
  etat: FicheEtat;
  adminPrefix: string;
  /** Le message : sans lui, pas de bouton « Créer la fiche prospect » (lot L1b). */
  submissionId?: string;
}): React.ReactElement {
  return (
    <div className="admin-card p-[var(--space-admin-4)]" data-testid="etat-commercial">
      {etat.type === "fiche" ? (
        <>
          <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
            <AdminBadge tone={etatCommercial(etat.statut).ton}>
              {etatCommercial(etat.statut).libelle}
            </AdminBadge>
            <a
              href={`/fr/${adminPrefix}/qualiopi/clients/${etat.id}`}
              className="admin-link"
              title={etat.raisonSociale}
            >
              Ouvrir la fiche · {etat.raisonSociale}
            </a>
          </div>
          <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            {PHRASE_DEVIENT_CLIENT}
          </p>
        </>
      ) : etat.type === "a-trancher" ? (
        <p className="text-[length:var(--text-admin-sm)]">
          Plusieurs fiches portent cette adresse ({etat.nombre}) : à trancher avant de proposer un
          devis.
        </p>
      ) : (
        <>
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Pas encore de fiche pour cette personne.
          </p>
          {submissionId ? <BoutonCreerFicheProspect submissionId={submissionId} /> : null}
        </>
      )}
    </div>
  );
}
