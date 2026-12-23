// Onglet « Équipe », section « À valider » : corrections d'indexation proposées (V2-8, K10).
// Composant serveur, +0 Ko de JavaScript. Les boutons ne changent QUE l'état de la proposition : rien n'est
// modifié sur le site (aucune redirection, aucune suppression). Valider ouvre un chantier pour l'équipe.
import { AdminBadge, AdminCard, AdminEmptyState } from "@/components/admin/ui";
import {
  ecarterCorrectionIndexation,
  remettreAuPlanIndexation,
  validerCorrectionIndexation,
} from "@/server/actions/content-gen/pilotage-corrections-indexation";
import type { ActionProposee } from "@/server/seo-pilotage/propositions-motifs/consignes";
import type { VueCorrections } from "@/server/seo-pilotage/propositions-motifs/lecture";
import { libelleMotif } from "@/server/seo-pilotage/motifs/codes";
import { ConfirmerAction } from "./ConfirmerAction";

const ACTIONS: Readonly<Record<ActionProposee, string>> = {
  redirection_301: "Rediriger vers la page qui la remplace",
  laisser_404: "Laisser disparaître (page introuvable)",
  corriger_liens: "Corriger les liens internes qui pointent vers elle",
  retirer_du_plan: "La retirer du plan du site",
  decision_will_1: "Rappel : décision n° 1 (questions fréquentes) en attente",
  url_deleted: "Prévenir Google que l'offre d'emploi n'existe plus",
  enrichir_ou_fusionner: "Enrichir le texte ou la fusionner avec une autre page",
  corriger_proxy: "Corriger la réponse du serveur (adresse mal codée)",
  reecrire_titres: "Réécrire les titres du gabarit (page témoin d'abord)",
};

export function CorrectionsIndexationVue({
  donnees,
  autorise = false,
}: {
  readonly donnees: VueCorrections | null;
  /** Rôle `super_admin` ou `admin` : l'action refuse tout autre rôle, donc les boutons ne sont pas montrés. */
  readonly autorise?: boolean;
}) {
  if (donnees === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Corrections d&apos;indexation proposées : <strong>indisponible</strong> pour
          l&apos;instant (ce n&apos;est pas un zéro).
        </p>
      </AdminCard>
    );
  }
  return (
    <AdminCard>
      <div className="space-y-4">
        <h3 className="text-base font-semibold">Corrections d&apos;indexation proposées</h3>
        <p className="admin-meta-block">
          Ce sont des propositions : « Valider » ouvre un chantier pour l&apos;équipe, « Écarter »
          la classe. Rien n&apos;est modifié sur le site par ces boutons.
        </p>
        {donnees.ouvertes.length === 0 ? (
          <AdminEmptyState
            title="Aucune correction proposée"
            description="Rien à valider cette semaine."
          />
        ) : (
          <ul className="space-y-3">
            {donnees.ouvertes.map((c) => (
              <li
                key={c.id}
                className="rounded border border-[color:var(--color-admin-border)] p-3"
              >
                <p className="text-sm font-semibold">
                  {ACTIONS[c.action]}{" "}
                  {c.decision ? <AdminBadge tone="warning">Décision</AdminBadge> : null}
                </p>
                <p className="text-sm">
                  Raison : {c.motif ? libelleMotif(c.motif) : "non indiquée"} ·{" "}
                  <span>{c.chemin}</span>
                  {c.cibleProposee ? <> → {c.cibleProposee}</> : null}
                </p>
                {c.preuves.length > 0 ? (
                  <ul className="list-disc pl-5 text-sm">
                    {c.preuves.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                ) : null}
                {c.sources.length > 0 ? (
                  <p className="text-sm">
                    Pages concernées : {c.sources.slice(0, 5).join(", ")}
                    {c.sources.length > 5 ? ` (et ${c.sources.length - 5} autre(s))` : ""}
                  </p>
                ) : null}
                {autorise ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <ConfirmerAction
                      libelle="Valider"
                      question="Ouvrir un chantier pour l'équipe ? Rien n'est modifié sur le site."
                      confirmer="Confirmer"
                      action={validerCorrectionIndexation}
                      champs={{ correctionId: c.id }}
                      plein
                    />
                    <ConfirmerAction
                      libelle="Écarter"
                      question="Classer cette proposition sans suite ?"
                      confirmer="Écarter"
                      action={ecarterCorrectionIndexation}
                      champs={{ correctionId: c.id }}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {donnees.retirees.length > 0 ? (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Adresses retirées du plan du site</h4>
            <ul className="space-y-2">
              {donnees.retirees.map((r) => (
                <li key={r.chemin} className="flex flex-wrap items-center gap-2 text-sm">
                  <span>
                    {r.chemin} · retirée le {r.le.slice(0, 10)}
                  </span>
                  {autorise ? (
                    <ConfirmerAction
                      libelle="Remettre au plan"
                      question="Remettre cette adresse au plan du site ? Elle ne sera plus retirée."
                      confirmer="Remettre"
                      action={remettreAuPlanIndexation}
                      champs={{ chemin: r.chemin }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {donnees.aRevalider.length > 0 ? (
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">À valider dans la Search Console</h4>
            <p className="text-sm">
              Ces adresses étaient en correction et sont de nouveau présentes dans Google :{" "}
              {donnees.aRevalider.join(", ")}.
            </p>
          </div>
        ) : null}
      </div>
    </AdminCard>
  );
}
