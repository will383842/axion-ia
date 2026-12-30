// Aperçu d'un job « à relire » avec le rendu RÉEL de la page publique qui le servira : le même
// composant que la page (`CorpsArticle2027`, `CorpsActualite2027`, `CorpsGuide2027`), choisi par la
// même règle de route (`resolveArticleRoute`). Rien n'est recopié ici hors la construction des
// données, faite depuis la sortie du job.
//
// Sécurité : tout le texte passe par `vueDepuisJob` / `preparerHtml` / `preparerTexte` (jetons de
// prix, assainissement, documents internes) avant d'atteindre un gabarit ; les adresses externes
// sont limitées à http(s).
//
// La page d'une ville n'a pas de gabarit à elle pour un contenu généré : un article ancré sur une
// ville est publié sous /blog, avec le lien vers la page ville (rendu ici comme en ligne).

import type { ContentType } from "../../../../../prisma/generated/client";
import { getVille } from "@/content/villes";
import { CorpsActualite2027 } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import type { TraductionActualite } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { CorpsGuide2027 } from "@/app/[locale]/guides/[slug]/_v2027/Corps";
import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { lienVilleComplement } from "@/app/[locale]/blog/_v2027/href-ville";
import {
  auteurArticle2027,
  gabarit2027,
  photoArticle2027,
} from "@/app/[locale]/blog/_v2027/rendu-commun";
import { itemsPourJsonLd } from "@/components/content-gen/ArticleFaq";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import {
  preparerHtml,
  preparerTexte,
  vueDepuisJob,
} from "@/features/console-contenus/fiche/vue-depuis-job";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { resolveArticleRoute } from "@/server/content-gen/blog/resolve-article-route";
import { franciserAlts } from "@/server/content-gen/blog/transformations";
import { parseStepsFromBody, type GuideArticleView } from "@/server/content-gen/guides/loader";
import { adresseFinale } from "@/server/content-gen/publication/adresse-finale";
import { chapoDeRepli } from "@/server/content-gen/shared/sources-et-chapo";

export interface JobApercu {
  readonly id: string;
  readonly contentType: ContentType;
  readonly anchorVilleSlug: string | null;
  readonly inputPayload: unknown;
  readonly templateId: string | null;
  readonly createdAt: Date;
  readonly outputJsonRaw: unknown;
}

/** Aucun article n'a cet identifiant : la lecture des citations (colonne UUID) ne rend rien. */
const ARTICLE_ABSENT = "00000000-0000-0000-0000-000000000000";

const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const objet = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const adresseWeb = (v: unknown): string | null =>
  /^https?:\/\//i.test(texte(v)) ? texte(v) : null;

export async function RenduApercu({ job }: { job: JobApercu }) {
  const sortie = objet(job.outputJsonRaw);
  const entree = objet(job.inputPayload);
  const { view, html, tocItems, chapo, tldr } = vueDepuisJob(job.outputJsonRaw, job);
  const slug = adresseFinale(job) ?? view.slug;
  const route = resolveArticleRoute({
    isNews: job.contentType === "blog_from_rss",
    templateVariant: job.templateId,
    slug,
  });
  const publie = job.createdAt;
  const corps = preparerHtml(texte(sortie.bodyHtml));

  if (route === "actualites") {
    const t = {
      title: view.title,
      slug,
      body: corps,
      bodyText: preparerTexte(texte(sortie.bodyText)) || null,
      excerpt: view.excerpt || null,
      metaDescription: view.metaDescription,
      ogImage: null,
      updatedAt: null,
      article: {
        id: ARTICLE_ABSENT,
        publishedAt: publie,
        createdAt: publie,
        featuredImage: view.featuredImage,
        featuredImageAltFr: view.featuredImageAlt,
        featuredImagePhotographerName: view.photographerName,
        featuredImagePhotographerUrl: view.photographerUrl,
        newsSourceUrl: adresseWeb(entree.rssLink),
        newsSourceName: texte(entree.rssSourceName) || null,
        newsCategory: null,
        publishedAtDateline: null,
        keyTakeaway: view.keyTakeaway,
        expertQuoteName: view.expertQuote?.name ?? null,
        expertQuoteTitle: view.expertQuote?.title ?? null,
        expertQuoteText: view.expertQuote?.text ?? null,
        faqJson: view.faqItems,
        indexationTier: "tier_3_noindex_nofollow",
        category: null,
      },
      // Seuls les champs lus par le gabarit sont fournis : la ligne n'existe pas encore en base.
    } as unknown as TraductionActualite;
    return <CorpsActualite2027 t={t} slug={slug} />;
  }

  if (route === "guides") {
    const etapes = parseStepsFromBody(corps);
    const mots = corps
      .replace(/<[^>]*>/g, " ")
      .split(/\s+/)
      .filter(Boolean).length;
    const guide: GuideArticleView = {
      slug,
      title: view.title,
      excerpt: view.metaDescription ?? "",
      body: corps,
      publishedAt: publie,
      updatedAt: publie,
      tier: "tier_3_noindex_nofollow",
      steps: etapes,
      hasStructuredSteps: etapes.length >= 2,
      readingTimeMinutes: Math.max(1, Math.round(mots / 220)),
      faqItems: view.faqItems,
      citations: [],
      featuredImage: view.featuredImage,
      featuredImageAlt: view.featuredImageAlt,
      photographerName: view.photographerName,
      photographerUrl: view.photographerUrl,
      keyTakeaway: view.keyTakeaway,
      expertQuote: view.expertQuote,
    };
    return <CorpsGuide2027 guide={guide} slug={slug} />;
  }

  const corpsFinal = prefixerLiensInternes(franciserAlts(html, view.title), "fr");
  const gabarit = gabaritsV2Actifs() ? gabarit2027(job, corpsFinal, view.title) : undefined;
  const { restantes, jsonLd: faqCorps } = faqPageUnique(view.faqItems, corpsFinal, null);
  const ville = view.villeSlug ? getVille(view.villeSlug) : undefined;
  return (
    <CorpsArticle2027
      {...(gabarit ? { gabarit } : {})}
      slug={slug}
      titre={view.title}
      chapo={chapoDeRepli(view.excerpt, view.metaDescription) || (chapo ?? "")}
      categorySlug={view.categorySlug}
      categorie={view.category}
      publieLe={view.publishedAt}
      majLe={view.updatedAt}
      lecture={view.readingTime}
      auteur={auteurArticle2027("fr")}
      html={corpsFinal}
      sommaire={tocItems.map((t) => ({ anchor: t.anchor, title: t.title }))}
      essentiel={tldr}
      faqItems={itemsPourJsonLd(restantes)}
      faqSansJsonLd={faqCorps !== null}
      photo={photoArticle2027(view, "fr")}
      jsonLd={[]}
      apercu
      fil={[
        { nom: "Accueil", href: "/" },
        { nom: "Blog", href: "/blog" },
        { nom: view.title, href: `/blog/${slug}` },
      ]}
      sources={view.citations}
      sourcesVerifiees={null}
      voisins={{ prev: null, next: null }}
      lies={[]}
      markdown={null}
      complements={{
        keyTakeaway: view.keyTakeaway,
        citation: <ArticleExpertQuote quote={view.expertQuote} locale="fr" />,
        ville:
          ville && ville.copy
            ? lienVilleComplement(
                { region: ville.region, slug: ville.slug, nom: ville.nameFr },
                slug,
              )
            : null,
      }}
      fin={null}
    />
  );
}
