// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Publication edit V2 — AdminPageShell + AdminPageHeader + AdminCard.
// Server Actions save + destroy préservées (updateArticle + deleteArticle).

import { FormulaireAction } from "@/components/admin/content-gen/FormulaireAction";
import Link from "next/link";
import { Eye } from "lucide-react";
import { redirect } from "next/navigation";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import {
  deleteArticle,
  remplacerPassageHorsCorps,
  updateArticle,
  type RemplacerPassageInput,
} from "@/server/actions/content-gen/article";
import {
  INDEXATION_TIER_LABELS_FR,
  articleStatusLabelFr,
} from "@/server/content-gen/shared/admin-labels";

interface ArticleData {
  id: string;
  // Typé sur les clés de la table de libellés (= l'enum Prisma `IndexationTier`) :
  // un niveau sans libellé ne peut pas arriver jusqu'ici.
  indexationTier: keyof typeof INDEXATION_TIER_LABELS_FR;
  status: string;
  qualityScore: number | null;
  seoScore: number | null;
  isNews: boolean;
  updatedAt: string;
  keyTakeaway: string | null;
  faqTextes: string[];
  expertQuoteText: string | null;
  directAnswer: string | null;
  translation: {
    title: string;
    slug: string;
    excerpt: string | null;
    metaTitle: string | null;
    metaDescription: string | null;
    body: string;
  };
}

interface Props {
  adminPrefix: string;
  article: ArticleData;
}

export function PublicationEditV2({ adminPrefix, article }: Props): React.ReactElement {
  const id = article.id;
  const t = article.translation;

  async function save(formData: FormData) {
    "use server";
    const slug = String(formData.get("slug") ?? "").trim();
    const excerpt = String(formData.get("excerpt") ?? "").trim();
    const metaTitle = String(formData.get("metaTitle") ?? "").trim();
    const metaDescription = String(formData.get("metaDescription") ?? "").trim();
    return updateArticle({
      articleId: id,
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      ...(slug ? { slug } : {}),
      ...(excerpt ? { excerpt } : {}),
      ...(metaTitle ? { metaTitle } : {}),
      ...(metaDescription ? { metaDescription } : {}),
    });
  }

  async function remplacer(formData: FormData) {
    "use server";
    return remplacerPassageHorsCorps({
      articleId: id,
      champ: String(formData.get("champ") ?? "") as RemplacerPassageInput["champ"],
      avant: String(formData.get("avant") ?? ""),
      apres: String(formData.get("apres") ?? ""),
      majVue: String(formData.get("majVue") ?? ""),
    });
  }

  async function destroy(formData: FormData) {
    "use server";
    const confirmation = String(formData.get("confirmation") ?? "");
    const r = await deleteArticle(id, confirmation);
    if (!r.ok) return r;
    redirect(`/fr/${adminPrefix}/content-gen/publications`);
  }

  const base = `/fr/${adminPrefix}/content-gen`;

  return (
    <AdminPageShell>
      <AdminPageHeader
        title={`Édition · ${t.title}`}
        // 🔴 Le sous-titre affichait « tier_1_indexable · published · score 65/54 » :
        // deux enums bruts et deux nombres sans nom (qualité, puis SEO).
        description={`${id} · ${INDEXATION_TIER_LABELS_FR[article.indexationTier]} · ${articleStatusLabelFr(article.status)} · Qualité ${article.qualityScore ?? "—"} · SEO ${article.seoScore ?? "—"}`}
        actions={
          <div className="flex gap-[var(--space-admin-3)]">
            <a
              href={article.isNews ? `/fr/actualites/${t.slug}` : `/fr/blog/${t.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-button-ghost"
            >
              <Eye size={14} aria-hidden="true" /> Voir la page publique
            </a>
            <Link href={`${base}/publications`} className="admin-button-ghost">
              ← Retour publications
            </Link>
          </div>
        }
      />

      <AdminCard className="mb-[var(--space-admin-5)]">
        <FormulaireAction action={save} messageSucces="Article enregistré.">
          <div className="admin-field">
            <label htmlFor="title" className="admin-label">
              Titre
            </label>
            <input
              id="title"
              name="title"
              defaultValue={t.title}
              required
              minLength={3}
              maxLength={255}
              className="admin-input"
            />
          </div>

          <div className="admin-filters-grid">
            <div className="admin-field">
              <label htmlFor="slug" className="admin-label">
                Slug (URL)
              </label>
              <input
                id="slug"
                name="slug"
                defaultValue={t.slug}
                className="admin-input"
                placeholder="laisser vide pour conserver"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="metaTitle" className="admin-label">
                Titre pour Google (70 caractères maximum)
              </label>
              <input
                id="metaTitle"
                name="metaTitle"
                defaultValue={t.metaTitle ?? ""}
                maxLength={70}
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="excerpt" className="admin-label">
              Résumé (affiché dans les listes)
            </label>
            <textarea
              id="excerpt"
              name="excerpt"
              rows={3}
              defaultValue={t.excerpt ?? ""}
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="metaDescription" className="admin-label">
              Meta description (≤ 160)
            </label>
            <textarea
              id="metaDescription"
              name="metaDescription"
              rows={2}
              defaultValue={t.metaDescription ?? ""}
              maxLength={160}
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="body" className="admin-label">
              Contenu de l&apos;article (HTML)
            </label>
            <textarea
              id="body"
              name="body"
              rows={20}
              defaultValue={t.body}
              required
              minLength={50}
              className="admin-input admin-input-mono admin-input-sm"
            />
          </div>

          <div className="admin-filters-actions">
            <button type="submit" className="admin-button">
              Enregistrer + revalidate + IndexNow ping (si tier-1)
            </button>
          </div>
        </FormulaireAction>
      </AdminCard>

      <AdminCard className="mb-[var(--space-admin-5)]">
        <h2 className="admin-h2">Remplacer un passage hors du corps</h2>
        <p className="admin-meta-block">
          Point clé, questions-réponses, citation d&apos;expert, réponse directe et extrait (le
          résumé « L&apos;essentiel » vient de la réponse directe, sinon de l&apos;extrait). Copiez
          le passage actuel depuis les textes ci-dessous : il doit n&apos;apparaître qu&apos;une
          fois dans le champ choisi.
        </p>
        {[
          { titre: "Point clé", textes: article.keyTakeaway ? [article.keyTakeaway] : [] },
          { titre: "Questions-réponses", textes: article.faqTextes },
          {
            titre: "Citation d'expert",
            textes: article.expertQuoteText ? [article.expertQuoteText] : [],
          },
          { titre: "Réponse directe", textes: article.directAnswer ? [article.directAnswer] : [] },
          { titre: "Extrait", textes: t.excerpt ? [t.excerpt] : [] },
        ].map(({ titre, textes }) => (
          <div key={titre} className="admin-field">
            <p className="admin-label">{titre}</p>
            {textes.length === 0 ? (
              <p className="admin-meta-small">Vide.</p>
            ) : (
              textes.map((texte, i) => (
                <p key={i} className="admin-meta-small whitespace-pre-wrap">
                  {texte}
                </p>
              ))
            )}
          </div>
        ))}

        <FormulaireAction
          action={remplacer}
          messageSucces="Passage remplacé."
          afficherMessageRetour
        >
          <input type="hidden" name="majVue" value={article.updatedAt} />
          <div className="admin-field">
            <label htmlFor="champ" className="admin-label">
              Champ
            </label>
            <select id="champ" name="champ" className="admin-input">
              <option value="keyTakeaway">Point clé</option>
              <option value="faqJson">Questions-réponses</option>
              <option value="expertQuoteText">Citation d&apos;expert</option>
              <option value="directAnswer">Réponse directe</option>
              <option value="excerpt">Extrait</option>
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="avant" className="admin-label">
              Passage actuel
            </label>
            <textarea id="avant" name="avant" rows={3} required className="admin-input" />
          </div>
          <div className="admin-field">
            <label htmlFor="apres" className="admin-label">
              Nouveau passage
            </label>
            <textarea id="apres" name="apres" rows={3} required className="admin-input" />
          </div>
          <div className="admin-filters-actions">
            <button type="submit" className="admin-button">
              Remplacer le passage
            </button>
          </div>
        </FormulaireAction>
      </AdminCard>

      <AdminCard className="border-l-4 border-l-[color:var(--color-admin-destructive)]">
        <h2 className="admin-h2">Suppression définitive</h2>
        <p className="admin-meta-block">
          L&apos;article et sa traduction sont supprimés définitivement. L&apos;historique de
          génération est conservé, comme l&apos;exige le registre des traitements (RGPD, article
          30). Les questions-réponses rattachées à cet article sont préservées : elles perdent
          simplement leur rattachement.
        </p>
        <FormulaireAction
          action={destroy}
          className="flex flex-wrap items-center gap-[var(--space-admin-3)]"
        >
          <input
            aria-label="Taper SUPPRIMER pour confirmer"
            type="text"
            name="confirmation"
            placeholder="Taper SUPPRIMER pour confirmer"
            className="admin-input max-w-[280px] flex-1"
            required
            pattern="SUPPRIMER"
            title="Saisir SUPPRIMER en majuscules pour confirmer."
          />
          <button type="submit" className="admin-button-danger">
            Supprimer définitivement
          </button>
        </FormulaireAction>
      </AdminCard>
    </AdminPageShell>
  );
}
