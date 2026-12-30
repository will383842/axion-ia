// Séparation Actualités (2026-07-01) — Centre de contrôle « Actualités / News RSS »
// dans le pôle LANCER. Regroupe au même endroit : le cap de news générées par
// jour, la fenêtre de fraîcheur, et des raccourcis vers les sources RSS + la page
// publique /actualites. Le réglage écrit dans le MÊME `ContentGenConfig.key=
// "policies"` que /settings/policies (SSOT unique) — on préserve les autres champs
// via closure sur `cfg` (aucun reset).

import { FormulaireAction } from "@/components/admin/content-gen/FormulaireAction";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ArrowRight, ExternalLink, CheckCircle2, AlertTriangle } from "lucide-react";
import { AdminPageShell, AdminPageHeader, AdminCard, AdminButton } from "@/components/admin/ui";
import { updatePolicies, type ContentPolicies } from "@/server/actions/content-gen/policies";
import type { EcarteJournal } from "@/server/content-gen/rss/sujet-actualite-io";
import { nombreSaisi } from "@/server/content-gen/shared/champ-numerique-reglage";

const LIBELLE_REGLE: Record<EcarteJournal["regle"], string> = {
  meme_annonce: "Même annonce",
  meme_acteur: "Même entreprise, même nouvelle",
  secours_lexical: "Titres très proches",
  saturation_acteur: "Déjà deux actualités récentes sur cette entreprise",
};

interface Props {
  cfg: ContentPolicies;
  rssSourceCount: number;
  publishedNewsCount: number;
  /** Actualités écartées pour doublon de sujet sur 14 jours, la plus récente d'abord. */
  ecartes?: ReadonlyArray<EcarteJournal>;
  adminPrefix: string;
  saved?: boolean;
}

/**
 * Présence de sources RSS actives.
 *
 * Le ✅ et le ⚠️ qui servaient ici se ressemblent à petite taille et ne
 * disaient rien à la synthèse vocale. Coche ou triangle, avec un nom
 * accessible, et la couleur ne fait plus que renforcer la forme.
 */
function EtatSources({ actives }: { actives: boolean }): React.ReactElement {
  const Icone = actives ? CheckCircle2 : AlertTriangle;
  return (
    <Icone
      size={15}
      aria-label={actives ? "Des sources RSS sont actives" : "Aucune source RSS active"}
      className="inline shrink-0 align-[-2px]"
      style={{ color: actives ? "var(--color-admin-success)" : "var(--color-admin-warning)" }}
    />
  );
}

export function NewsControlV2({
  cfg,
  rssSourceCount,
  publishedNewsCount,
  ecartes = [],
  adminPrefix,
  saved = false,
}: Props): React.ReactElement {
  async function save(formData: FormData) {
    "use server";
    // On repart de la config complète (closure) et on n'écrase QUE les champs
    // news → les autres policies (plagiat, retention, auto-publish…) intactes.
    // Une case décochée n'est PAS transmise → on lit explicitement le checkbox.
    const resultat = await updatePolicies({
      ...cfg,
      newsAutoPublish: formData.get("newsAutoPublish") === "on",
      rssMaxPerDay: nombreSaisi(formData.get("rssMaxPerDay"), cfg.rssMaxPerDay),
      rssMaxPerWeek: nombreSaisi(formData.get("rssMaxPerWeek"), cfg.rssMaxPerWeek),
      rssMaxAgeDays: nombreSaisi(formData.get("rssMaxAgeDays"), cfg.rssMaxAgeDays),
    });
    if (!resultat.ok) return resultat;
    // Feedback visible : `updatePolicies` revalide la page Policies (SSOT), pas
    // celle-ci → on rafraîchit CETTE page + on redirige avec ?saved=1 pour
    // afficher la confirmation (sinon l'utilisateur croit que « rien ne se passe »).
    revalidatePath(`/fr/${adminPrefix}/content-gen/news`);
    redirect(`/fr/${adminPrefix}/content-gen/news?saved=1`);
  }

  const base = `/fr/${adminPrefix}/content-gen`;

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Actualités / News RSS"
        description="Pilotez le volume d'actualités générées par jour depuis vos sources RSS. Les news sont publiées séparément du blog, sur /actualites."
      />

      {saved ? (
        <div role="status" className="admin-alert admin-alert-success mb-[var(--space-admin-4)]">
          Réglages enregistrés.
        </div>
      ) : null}

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">État</h2>
        <ul className="admin-meta-block">
          <li>
            <EtatSources actives={rssSourceCount > 0} /> <strong>Sources RSS actives :</strong>{" "}
            {rssSourceCount}
            {rssSourceCount === 0 ? (
              <>
                {" "}
                — aucune source active : aucune actualité ne sera générée.{" "}
                <AdminButton href={`${base}/rss`} variant="ghost" size="sm" iconAfter={ArrowRight}>
                  Ajouter une source
                </AdminButton>
              </>
            ) : (
              <>
                {" · "}
                <AdminButton href={`${base}/rss`} variant="ghost" size="sm" iconAfter={ArrowRight}>
                  Gérer les sources
                </AdminButton>
              </>
            )}
          </li>
          <li>
            <strong>Actualités publiées (indexables) :</strong> {publishedNewsCount}
            {" · "}
            <AdminButton
              href="/fr/actualites"
              target="_blank"
              rel="noopener noreferrer"
              variant="ghost"
              size="sm"
              iconAfter={ExternalLink}
            >
              Voir la page publique /actualites
            </AdminButton>
          </li>
        </ul>
      </AdminCard>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Écartés pour doublon (14 jours) : {ecartes.length}</h2>
        <p className="admin-meta-block">
          Une actualité est écartée quand une autre source a déjà repris le même sujet : elle
          n&apos;est pas rédigée et ne coûte rien.
        </p>
        {ecartes.length === 0 ? (
          <p className="admin-meta-block">Aucun doublon écarté pour l&apos;instant.</p>
        ) : (
          <ul className="admin-meta-block">
            {ecartes.map((e) => (
              <li key={e.hash}>
                <strong>
                  {new Date(e.date).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                </strong>{" "}
                · {e.titreSource} ({e.site}) · même sujet que{" "}
                <a href={`${base}/jobs/${e.avecId}`}>{e.avecTitre}</a> · {LIBELLE_REGLE[e.regle]}
                {e.regle === "saturation_acteur" ? "" : ` · ${Math.round(e.score * 100)} %`}
                {e.degrade ? " · sans analyse sémantique" : ""}
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      <AdminCard>
        <FormulaireAction action={save} messageSucces="Réglages enregistrés.">
          <div className="admin-field">
            <label className="admin-label">
              <input type="checkbox" name="newsAutoPublish" defaultChecked={cfg.newsAutoPublish} />{" "}
              Publier automatiquement les actualités (Google News) — décoché = les news partent en
              file de relecture avant mise en ligne
            </label>
            <p className="admin-meta-block">
              {cfg.publicationSansRelectureAutorisee === true
                ? null
                : "⚠️ Sans effet tant que « Autoriser la publication sans relecture » (Règles de publication) est décoché : toutes les actualités partent en relecture. "}
              Quand activé, une actualité est publiée dès que son score qualité atteint{" "}
              <strong>{cfg.rssAutoPublishMinScore}</strong> (réglable dans « Règles de publication
              »). En dessous, elle part en relecture. L&apos;anti-plagiat vs source (Jaccard{" "}
              {cfg.plagiarismJaccardRss}) reste toujours actif.
            </p>
          </div>

          <div className="admin-field">
            <label htmlFor="rssMaxPerDay" className="admin-label">
              Nombre max d&apos;actualités générées par jour (0 = mettre les news en pause)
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
              Nombre max d&apos;actualités par semaine, sur 7 jours glissants (de 0 à 7 ; 0 = mettre
              les news en pause). Une seule par jour au plus : seules les plus utiles à un dirigeant
              de TPE/PME sont retenues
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
              Fraîcheur max d&apos;une news (jours) : au-delà, la news est abandonnée (jamais de
              news périmée)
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

          <div className="admin-filters-actions">
            <button type="submit" className="admin-button">
              Enregistrer
            </button>
          </div>
        </FormulaireAction>

        <p className="admin-meta-block mt-[var(--space-admin-4)]">
          Réglages avancés (score auto-publish, seuils anti-plagiat, rétention) :{" "}
          <AdminButton
            href={`${base}/settings/policies`}
            variant="ghost"
            size="sm"
            iconAfter={ArrowRight}
          >
            Règles de publication
          </AdminButton>
        </p>
      </AdminCard>
    </AdminPageShell>
  );
}
