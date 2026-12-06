// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Policies settings V2 — AdminPageShell + AdminPageHeader + AdminCard.

import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { updatePolicies } from "@/server/actions/content-gen/policies";

interface PoliciesConfig {
  rssAutoPublishMinScore: number;
  plagiarismJaccardInternal: number;
  plagiarismJaccardRss: number;
  tier3RetentionDays: number;
  factoryAutoPublishAllBlogTypes: boolean;
  factoryAutoPromoteTier1MinScore: number;
  rssMaxPerDay: number;
  rssMaxAgeDays: number;
  newsAutoPublish: boolean;
  publicationSansRelectureAutorisee?: boolean;
}

interface Props {
  cfg: PoliciesConfig;
}

export function PoliciesV2({ cfg }: Props): React.ReactElement {
  async function save(formData: FormData) {
    "use server";
    await updatePolicies({
      rssAutoPublishMinScore: Number(formData.get("rssAutoPublishMinScore") ?? 0),
      plagiarismJaccardInternal: Number(formData.get("plagiarismJaccardInternal") ?? 0),
      plagiarismJaccardRss: Number(formData.get("plagiarismJaccardRss") ?? 0),
      tier3RetentionDays: Number(formData.get("tier3RetentionDays") ?? 0),
      // Sans effet (2026-12-05) : la valeur enregistrée est conservée par `updatePolicies`.
      factoryAutoPublishAllBlogTypes: cfg.factoryAutoPublishAllBlogTypes,
      factoryAutoPromoteTier1MinScore: Number(formData.get("factoryAutoPromoteTier1MinScore") ?? 0),
      rssMaxPerDay: Number(formData.get("rssMaxPerDay") ?? 20),
      rssMaxAgeDays: Number(formData.get("rssMaxAgeDays") ?? 3),
      newsAutoPublish: cfg.newsAutoPublish,
    });
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Règles de publication"
        description="Aucun article n’est publié sans validation humaine. Seuils de score, plafonds des flux RSS, seuils de plagiat et durée de conservation des contenus de troisième niveau."
      />

      <AdminCard>
        <form action={save}>
          <div className="admin-field">
            <p className="admin-label">
              <strong>
                Aucun article n’est publié sans la validation explicite d’une personne.
              </strong>{" "}
              Blog, actualités, guides, plan 365 : tout contenu généré attend son approbation dans
              /review-queue, et la génération est plafonnée à 3 contenus par jour (actualités RSS
              comprises). Ce n’est plus un réglage : l’ancienne case « publication sans relecture »
              et les deux cases d’auto-publication sont conservées en base mais n’ont aucun effet.
            </p>
          </div>

          <div className="admin-field">
            <label className="admin-label">
              <input
                type="checkbox"
                checked={cfg.publicationSansRelectureAutorisee === true}
                disabled
                readOnly
              />{" "}
              Ancienne autorisation « sans relecture » (valeur conservée, sans effet)
            </label>
          </div>

          <div className="admin-field">
            <label className="admin-label">
              <input
                type="checkbox"
                checked={cfg.factoryAutoPublishAllBlogTypes}
                disabled
                readOnly
              />{" "}
              Ancien interrupteur « full auto-publish » (valeur conservée, sans effet : aucun type
              de contenu ne se publie sans validation)
            </label>
          </div>

          <div className="admin-field">
            <label htmlFor="factoryAutoPromoteTier1MinScore" className="admin-label">
              Promotion tier-1 indexable si score ≥ (0 = tout indexable, pas de noindex)
            </label>
            <input
              id="factoryAutoPromoteTier1MinScore"
              name="factoryAutoPromoteTier1MinScore"
              type="number"
              min="0"
              max="100"
              defaultValue={cfg.factoryAutoPromoteTier1MinScore}
              className="admin-input"
              required
            />
          </div>

          <div className="admin-field">
            <label className="admin-label">
              <input type="checkbox" checked={cfg.newsAutoPublish} disabled readOnly /> Ancien
              interrupteur « auto-publier les news » (valeur conservée, sans effet : les actualités
              attendent leur validation dans /review-queue)
            </label>
          </div>

          <div className="admin-field">
            <label htmlFor="rssMaxPerDay" className="admin-label">
              News RSS max par jour (cap volume — 0 = pause RSS)
            </label>
            <input
              id="rssMaxPerDay"
              name="rssMaxPerDay"
              type="number"
              min="0"
              max="200"
              defaultValue={cfg.rssMaxPerDay}
              className="admin-input"
              required
            />
          </div>

          <div className="admin-field">
            <label htmlFor="rssMaxAgeDays" className="admin-label">
              News RSS — fraîcheur max (jours) : au-delà la news est abandonnée (jamais périmée)
            </label>
            <input
              id="rssMaxAgeDays"
              name="rssMaxAgeDays"
              type="number"
              min="1"
              max="30"
              defaultValue={cfg.rssMaxAgeDays}
              className="admin-input"
              required
            />
          </div>

          <div className="admin-filters-grid">
            <div className="admin-field">
              <label htmlFor="rssAutoPublishMinScore" className="admin-label">
                Seuil de note des actualités (sans effet sur la publication : toute actualité attend sa validation)
              </label>
              <input
                id="rssAutoPublishMinScore"
                name="rssAutoPublishMinScore"
                type="number"
                min="0"
                max="100"
                defaultValue={cfg.rssAutoPublishMinScore}
                className="admin-input"
                required
              />
            </div>
            <div className="admin-field">
              <label htmlFor="plagiarismJaccardInternal" className="admin-label">
                Jaccard plagiat interne (0-1)
              </label>
              <input
                id="plagiarismJaccardInternal"
                name="plagiarismJaccardInternal"
                type="number"
                step="0.01"
                min="0"
                max="1"
                defaultValue={cfg.plagiarismJaccardInternal}
                className="admin-input"
                required
              />
            </div>
            <div className="admin-field">
              <label htmlFor="plagiarismJaccardRss" className="admin-label">
                Jaccard plagiat RSS (0-1)
              </label>
              <input
                id="plagiarismJaccardRss"
                name="plagiarismJaccardRss"
                type="number"
                step="0.01"
                min="0"
                max="1"
                defaultValue={cfg.plagiarismJaccardRss}
                className="admin-input"
                required
              />
            </div>
            <div className="admin-field">
              <label htmlFor="tier3RetentionDays" className="admin-label">
                Retention tier-3 (jours)
              </label>
              <input
                id="tier3RetentionDays"
                name="tier3RetentionDays"
                type="number"
                min="1"
                max="730"
                defaultValue={cfg.tier3RetentionDays}
                className="admin-input"
                required
              />
            </div>
          </div>

          <div className="admin-filters-actions">
            <button type="submit" className="admin-button">
              Enregistrer
            </button>
          </div>
        </form>
      </AdminCard>
    </AdminPageShell>
  );
}
