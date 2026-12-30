// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Policies settings V2 — AdminPageShell + AdminPageHeader + AdminCard.

import { lireChampNumerique } from "@/server/content-gen/shared/champ-numerique-reglage";
import { FormulaireAction } from "@/components/admin/content-gen/FormulaireAction";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import {
  updatePolicies,
  updateVolumeBudget,
  type LigneVolumeBudget,
  type VolumeBudget,
} from "@/server/actions/content-gen/policies";

interface PoliciesConfig {
  rssAutoPublishMinScore: number;
  plagiarismJaccardInternal: number;
  plagiarismJaccardRss: number;
  tier3RetentionDays: number;
  factoryAutoPublishAllBlogTypes: boolean;
  factoryAutoPromoteTier1MinScore: number;
  rssMaxPerDay: number;
  rssMaxPerWeek: number;
  rssMaxAgeDays: number;
  newsAutoPublish: boolean;
  publicationSansRelectureAutorisee?: boolean;
  publicationAutoBlog?: boolean;
  publicationAutoChaine?: boolean;
  articlesMaxJourSousRelecture?: number;
}

interface Props {
  cfg: PoliciesConfig;
  volume: VolumeBudget;
  adminPrefix: string;
}

function Applique({
  ligne,
  unite,
  repli,
}: {
  ligne: LigneVolumeBudget;
  unite: string;
  repli: string;
}): React.ReactElement {
  const valeur = ligne.appliquee === null ? repli : `${ligne.appliquee}${unite}`;
  return (
    <p className="admin-help">
      Appliqué en ce moment : <strong>{valeur}</strong> — bridé par {ligne.brideur}.
    </p>
  );
}

function nombreOuNull(brut: FormDataEntryValue | null): number | null {
  const t = typeof brut === "string" ? brut.trim().replace(",", ".") : "";
  return t === "" ? null : Number(t);
}

export function PoliciesV2({ cfg, volume, adminPrefix }: Props): React.ReactElement {
  async function save(formData: FormData) {
    "use server";
    const champs = [
      ["rssAutoPublishMinScore", "Score minimal RSS", 0, 100, false],
      ["plagiarismJaccardInternal", "Jaccard plagiat interne", 0, 1, false],
      ["plagiarismJaccardRss", "Jaccard plagiat RSS", 0, 1, false],
      ["tier3RetentionDays", "Rétention tier-3 (jours)", 1, 730, true],
      ["factoryAutoPromoteTier1MinScore", "Score de promotion tier-1", 0, 100, true],
      ["rssMaxPerDay", "RSS max par jour", 0, 200, true],
      ["rssMaxPerWeek", "Actualités max par semaine", 0, 7, true],
      ["rssMaxAgeDays", "RSS âge max (jours)", 1, 30, true],
    ] as const;
    const valeurs: Record<string, number> = {};
    for (const [nom, libelle, min, max, entier] of champs) {
      const r = lireChampNumerique(formData.get(nom), {
        libelle,
        min,
        max,
        entier,
        actuelle: cfg[nom],
      });
      if (!r.ok) return { ok: false as const, message: r.message };
      valeurs[nom] = r.valeur;
    }
    // Champ vide = retour au défaut (3) : la clé n'est pas enregistrée.
    let sousRelecture = cfg.articlesMaxJourSousRelecture;
    if (formData.has("articlesMaxJourSousRelecture")) {
      const n = nombreOuNull(formData.get("articlesMaxJourSousRelecture"));
      if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 60)) {
        return {
          ok: false as const,
          message: "Articles par jour sous relecture : un nombre entier de 1 à 60, ou vide.",
        };
      }
      sousRelecture = n ?? undefined;
    }
    return updatePolicies({
      rssAutoPublishMinScore: valeurs.rssAutoPublishMinScore!,
      plagiarismJaccardInternal: valeurs.plagiarismJaccardInternal!,
      plagiarismJaccardRss: valeurs.plagiarismJaccardRss!,
      tier3RetentionDays: valeurs.tier3RetentionDays!,
      factoryAutoPublishAllBlogTypes: formData.get("factoryAutoPublishAllBlogTypes") === "on",
      factoryAutoPromoteTier1MinScore: valeurs.factoryAutoPromoteTier1MinScore!,
      rssMaxPerDay: valeurs.rssMaxPerDay!,
      rssMaxPerWeek: valeurs.rssMaxPerWeek!,
      rssMaxAgeDays: valeurs.rssMaxAgeDays!,
      newsAutoPublish: formData.get("newsAutoPublish") === "on",
      publicationSansRelectureAutorisee: formData.get("publicationSansRelectureAutorisee") === "on",
      publicationAutoBlog: formData.get("publicationAutoBlog") === "on",
      publicationAutoChaine: formData.get("publicationAutoChaine") === "on",
      ...(sousRelecture === undefined ? {} : { articlesMaxJourSousRelecture: sousRelecture }),
    });
  }

  async function saveVolume(formData: FormData) {
    "use server";
    return updateVolumeBudget({
      generation: nombreOuNull(formData.get("generation")),
      publication: nombreOuNull(formData.get("publication")),
      budgetUsd: nombreOuNull(formData.get("budgetUsd")),
    });
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Règles de publication"
        description="Publication automatique, seuils de score, plafonds des flux RSS, seuils de plagiat et durée de conservation des contenus de troisième niveau."
      />

      <AdminCard>
        <h2 className="admin-section-title">Volume et budget par jour</h2>
        <p className="admin-help">
          Réglez ici le rythme du générateur, sans toucher au serveur. Champ vide = le réglage
          habituel s’applique. Quand plusieurs limites existent, la plus basse gagne.
        </p>
        <FormulaireAction action={saveVolume} messageSucces="Volume et budget enregistrés.">
          <div className="admin-field">
            <label htmlFor="generation" className="admin-label">
              Articles générés par jour (1 à 1000)
            </label>
            <input
              id="generation"
              name="generation"
              type="number"
              min="1"
              max="1000"
              step="1"
              defaultValue={volume.generation.saisie ?? ""}
              placeholder={`Habituel : ${volume.valeurDefaut.generation}`}
              className="admin-input"
            />
            <Applique ligne={volume.generation} unite=" articles" repli="—" />
          </div>
          <div className="admin-field">
            <label htmlFor="publication" className="admin-label">
              Publications par jour (1 à 1000)
            </label>
            <input
              id="publication"
              name="publication"
              type="number"
              min="1"
              max="1000"
              step="1"
              defaultValue={volume.publication.saisie ?? ""}
              placeholder="Habituel : montée en charge automatique"
              className="admin-input"
            />
            <Applique
              ligne={volume.publication}
              unite=" publications"
              repli="montée en charge automatique"
            />
          </div>
          <div className="admin-field">
            <label htmlFor="budgetUsd" className="admin-label">
              Budget du générateur par jour, en dollars (1 à 1000)
            </label>
            <input
              id="budgetUsd"
              name="budgetUsd"
              type="number"
              min="1"
              max="1000"
              step="0.5"
              defaultValue={volume.budgetUsd.saisie ?? ""}
              placeholder={`Habituel : ${volume.valeurDefaut.budgetUsd}`}
              className="admin-input"
            />
            <Applique ligne={volume.budgetUsd} unite=" $" repli="—" />
          </div>
          <p className="admin-help">
            Rappel : les plafonds de dépense propres à Claude (jour et mois) se règlent dans{" "}
            <a className="underline" href={`/fr/${adminPrefix}/content-gen/settings/providers`}>
              l’écran des fournisseurs
            </a>{" "}
            et s’ajoutent à ce budget : la limite la plus basse arrête la génération.
          </p>
          <div className="admin-filters-actions">
            <button type="submit" className="admin-button">
              Enregistrer le volume et le budget
            </button>
          </div>
        </FormulaireAction>
      </AdminCard>

      <AdminCard>
        <FormulaireAction action={save} messageSucces="Réglages enregistrés.">
          <div className="admin-field">
            <label className="admin-label">
              <input
                type="checkbox"
                name="publicationAutoBlog"
                defaultChecked={cfg.publicationAutoBlog === true}
              />{" "}
              Contrôle de plus pour les articles du blog publiés automatiquement (éteint par
              défaut). Cette case ne publie rien à elle seule. Pour qu’un article du blog parte sans
              relecture, il faut cocher les deux cases « Autoriser la publication SANS relecture
              humaine » et « Full auto-publish », plus bas. Celle-ci ajoute alors un dernier
              contrôle avant la mise en ligne. Les réseaux sociaux et les e-mails ne sont pas
              concernés.
            </label>
          </div>

          <div className="admin-field">
            <label className="admin-label">
              <input
                type="checkbox"
                name="publicationAutoChaine"
                defaultChecked={cfg.publicationAutoChaine === true}
              />{" "}
              Publier sans relecture les titres 2027 qui passent tous les contrôles (éteint par
              défaut). Décoché : tous les titres écrits par la nouvelle chaîne attendent votre
              relecture. Coché : seuls partent les articles sans défaut de fond, sans doute noté et
              dont tous les contrôles ont pu être faits ; les autres restent à relire. Sans effet
              tant que la case ci-dessous n’est pas cochée et que la publication automatique du plan
              2027 n’est pas allumée sur le serveur.
            </label>
          </div>

          <div className="admin-field">
            <label className="admin-label">
              <input
                type="checkbox"
                name="publicationSansRelectureAutorisee"
                defaultChecked={cfg.publicationSansRelectureAutorisee === true}
              />{" "}
              Autoriser la publication SANS relecture humaine (retour arrière). Décoché (par défaut)
              = tout contenu généré attend sa validation dans /review-queue, les deux cases
              d’auto-publication ci-dessous n’ont alors aucun effet, les articles approuvés
              automatiquement et pas encore en ligne reviennent à relire (titres 2027 compris ; un
              article approuvé par une personne part toujours), et la génération est plafonnée au
              nombre réglé ci-dessous (3 par jour par défaut).
            </label>
          </div>

          <div className="admin-field">
            <label htmlFor="articlesMaxJourSousRelecture" className="admin-label">
              Articles par jour sous relecture (1 à 60, vide = 3). Ne dépasse jamais « Articles
              générés par jour ». Les actualités gardent leur propre limite. Sans effet quand la
              publication sans relecture est autorisée.
            </label>
            <input
              id="articlesMaxJourSousRelecture"
              name="articlesMaxJourSousRelecture"
              type="number"
              min="1"
              max="60"
              step="1"
              defaultValue={cfg.articlesMaxJourSousRelecture ?? ""}
              placeholder="Habituel : 3"
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label className="admin-label">
              <input
                type="checkbox"
                name="factoryAutoPublishAllBlogTypes"
                defaultChecked={cfg.factoryAutoPublishAllBlogTypes}
              />{" "}
              Full auto-publish (sans effet sans l’autorisation ci-dessus) — publie TOUS les types
              automatiquement, sans relecture (décocher = repasse en validation manuelle via
              /review-queue)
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
              <input type="checkbox" name="newsAutoPublish" defaultChecked={cfg.newsAutoPublish} />{" "}
              Auto-publier les news en Actualités (Google News) — décoché = review queue (cf. onglet
              Actualités, pôle Lancer)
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
            <label htmlFor="rssMaxPerWeek" className="admin-label">
              Actualités max par semaine (7 jours glissants, de 0 à 7 — 0 = pause). Une seule par
              jour au plus ; seules les plus utiles à un dirigeant de TPE/PME sont retenues
            </label>
            <input
              id="rssMaxPerWeek"
              name="rssMaxPerWeek"
              type="number"
              min="0"
              max="7"
              defaultValue={cfg.rssMaxPerWeek}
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
                RSS auto-publish min score
              </label>
              <input
                id="rssAutoPublishMinScore"
                name="rssAutoPublishMinScore"
                type="number"
                min="0"
                max="100"
                defaultValue={cfg.rssAutoPublishMinScore}
                className="admin-input"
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
              />
            </div>
          </div>

          <div className="admin-filters-actions">
            <button type="submit" className="admin-button">
              Enregistrer
            </button>
          </div>
        </FormulaireAction>
      </AdminCard>
    </AdminPageShell>
  );
}
