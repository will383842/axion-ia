// Onglet « Équipe », section « À valider » : corrections d'indexation proposées (V2-8, K10).
// Composant serveur, +0 Ko de JavaScript. Les boutons ne changent QUE l'état de la proposition : rien n'est
// modifié sur le site (aucune redirection, aucune suppression). Valider ouvre un chantier pour l'équipe.
// Exception, éteinte par défaut (`SEO_REDIRECTIONS_ENABLED`) : valider une redirection la crée vraiment.
import { AdminBadge, AdminCard, AdminEmptyState } from "@/components/admin/ui";
import {
  annulerRedirectionIndexation,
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

const VERDICTS: Readonly<Record<string, string>> = {
  provisoire: "mesure en cours",
  efficace: "effet positif",
  neutre: "sans effet",
  nuisible: "effet négatif",
  indetermine: "effet indéterminé",
  perturbe: "mesure perturbée par une mise à jour de Google",
};

/** `AAAA-MM-JJ…` en `jj/mm/aaaa`. */
const jourFr = (j: string): string => `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}`;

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
  const redirections = donnees.redirections;
  const cree = (c: VueCorrections["ouvertes"][number]): boolean =>
    redirections !== undefined && c.action === "redirection_301" && c.cibleProposee !== null;
  return (
    <AdminCard>
      <div className="space-y-4">
        <h3 className="text-base font-semibold">Corrections d&apos;indexation proposées</h3>
        <p className="admin-meta-block">
          Ce sont des propositions : « Valider » ouvre un chantier pour l&apos;équipe, « Écarter »
          la classe.{" "}
          {redirections === undefined
            ? "Rien n'est modifié sur le site par ces boutons."
            : "Seule une redirection validée change le site : elle s'annule plus bas."}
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
                {cree(c) ? (
                  <p className="text-sm">
                    Aperçu : ouvrir{" "}
                    <a className="underline" href={c.chemin} target="_blank" rel="noreferrer">
                      l&apos;ancienne adresse
                    </a>{" "}
                    (doit être introuvable) et{" "}
                    <a
                      className="underline"
                      href={c.cibleProposee ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                    >
                      la page d&apos;arrivée
                    </a>
                    .
                  </p>
                ) : null}
                {autorise ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <ConfirmerAction
                      libelle="Valider"
                      question={
                        cree(c)
                          ? `Rediriger ${c.chemin} vers ${c.cibleProposee} pour tous les visiteurs ? Annulable à tout moment.`
                          : "Ouvrir un chantier pour l'équipe ? Rien n'est modifié sur le site."
                      }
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
        {redirections === null ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            Redirections en place : <strong>indisponible</strong> pour l&apos;instant (ce n&apos;est
            pas un zéro).
          </p>
        ) : null}
        {redirections && redirections.length > 0 ? (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Redirections en place</h4>
            <ul className="space-y-2">
              {redirections.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span>
                    {r.source} → {r.cible} · {r.fusion ? "article fusionné " : ""}depuis le{" "}
                    {jourFr(r.creeLe)} ·{" "}
                    {r.mesure
                      ? `${VERDICTS[r.mesure.etat] ?? r.mesure.etat} (J+${r.mesure.jour})`
                      : "pas encore mesurée"}
                  </span>
                  {autorise ? (
                    <ConfirmerAction
                      libelle="Annuler la redirection"
                      question={
                        r.fusion
                          ? "Annuler cette fusion ? L'article revient en ligne comme avant (s'il n'a pas été modifié depuis), et cette adresse ne pourra plus être redirigée d'ici."
                          : "Annuler cette redirection ? L'ancienne adresse redevient introuvable, et ne sera plus redirigée d'ici."
                      }
                      confirmer="Annuler la redirection"
                      action={annulerRedirectionIndexation}
                      champs={{ redirectionId: r.id }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {donnees.retirees.length > 0 ? (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Adresses retirées du plan du site</h4>
            <ul className="space-y-2">
              {donnees.retirees.map((r) => (
                <li key={r.chemin} className="flex flex-wrap items-center gap-2 text-sm">
                  <span>
                    {r.chemin} · retirée le {jourFr(r.le)}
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
