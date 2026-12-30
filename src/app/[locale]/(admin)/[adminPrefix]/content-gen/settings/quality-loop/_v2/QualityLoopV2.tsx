// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Quality loop V2 — AdminPageShell + AdminPageHeader + AdminCard.
// Sprint correctif SP-01 : error UI via QualityLoopFormClient.

import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { updateQualityLoop } from "@/server/actions/content-gen/policies";
import type { Mesure } from "@/server/content-gen/quality/stats-boucle-qualite";
import type { StatsBoucleAvecMois } from "@/server/content-gen/quality/stats-boucle-qualite-io";
import { QualityLoopFormClient } from "@/components/admin/content-gen/QualityLoopFormClient";
import { montantUsd } from "@/lib/montant-usd";
import { nombreSaisi } from "@/server/content-gen/shared/champ-numerique-reglage";

interface QualityLoopConfig {
  enabled: boolean;
  minScoreThreshold: number;
  targetScore: number;
  maxAttemptsAuto: number;
  monthlyBudgetCapUsd: number;
}

interface Props {
  cfg: QualityLoopConfig;
  stats?: StatsBoucleAvecMois | null;
}

function mesure(m: Mesure<number>, suffixe = ""): string {
  return m.etat === "ok" ? `${m.valeur}${suffixe}` : `non disponible (${m.raison})`;
}

export function QualityLoopV2({ cfg, stats }: Props): React.ReactElement {
  async function save(formData: FormData) {
    "use server";
    return updateQualityLoop({
      enabled: formData.get("enabled") === "on",
      minScoreThreshold: nombreSaisi(formData.get("minScoreThreshold"), cfg.minScoreThreshold),
      targetScore: nombreSaisi(formData.get("targetScore"), cfg.targetScore),
      maxAttemptsAuto: nombreSaisi(formData.get("maxAttemptsAuto"), cfg.maxAttemptsAuto),
      monthlyBudgetCapUsd: nombreSaisi(
        formData.get("monthlyBudgetCapUsd"),
        cfg.monthlyBudgetCapUsd,
      ),
    });
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Boucle qualité"
        description="Relance automatique de la rédaction quand le score qualité est insuffisant."
      />

      <AdminCard>
        <QualityLoopFormClient cfg={cfg} saveAction={save} />
      </AdminCard>

      <AdminCard className="mt-[var(--space-admin-5)]">
        <h2 className="admin-h2">Sur les 7 derniers jours</h2>
        {stats ? (
          <>
            <ul className="admin-inline-list">
              <li>
                <strong>Articles passés par la boucle :</strong> {stats.stats.passes}
              </li>
              <li>
                <strong>Corrigés avec succès (note finale ≥ {cfg.targetScore}) :</strong>{" "}
                {mesure(stats.stats.corriges)}
              </li>
              <li>
                <strong>Encore sous le seuil minimum ({cfg.minScoreThreshold}) :</strong>{" "}
                {mesure(stats.stats.sousSeuil)}
              </li>
              <li>
                <strong>Note moyenne avant (au premier passage de la fenêtre) :</strong>{" "}
                {mesure(stats.stats.scoreMoyenAvant, "/100")}
              </li>
              <li>
                <strong>Note moyenne après (note actuelle) :</strong>{" "}
                {mesure(stats.stats.scoreMoyenApres, "/100")}
              </li>
              <li>
                <strong>
                  Passages d&apos;amélioration cumulés de ces articles (toute leur vie, pas
                  seulement 7 jours) :
                </strong>{" "}
                {stats.stats.passagesUtilises}
              </li>
              <li>
                <strong>Coût de la boucle :</strong> {mesure(stats.stats.cout)}
                {stats.coutMoisUsd !== null
                  ? ` ; cumul du mois en cours : ${montantUsd(stats.coutMoisUsd)}`
                  : ""}
              </li>
            </ul>
            <p className="admin-meta-block">
              Lecture seule. Seuil et cible sont ceux des réglages actuels ; la note finale est la
              note actuelle de l&apos;article.
              {stats.tronque ? " Journal tronqué : les chiffres sont partiels." : ""}
            </p>
          </>
        ) : (
          <p className="admin-meta">Statistiques non disponibles : lecture impossible.</p>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
