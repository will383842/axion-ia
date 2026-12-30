// Aperçu d'un contenu avec le gabarit du site (lot L5 ; C53 : les articles sont rendus par la page publique 2027). Composant SERVEUR, aucun JavaScript client.
// Le corps reçu est DÉJÀ assaini par `vue-depuis-job.ts` / `lire-fiche.ts` (chaîne de l'aperçu) :
// ce composant ne pose jamais de HTML qui n'en vienne pas.
//
// Les blocs qui dépendent d'articles voisins (précédent/suivant, questions associées, suggestions)
// sont laissés vides : la mention en bas de page le dit. Pas de JSON-LD (console en noindex).
// Le gabarit rend le seul <h1> de la page ; pas de <main> (le cadre en pose un).

import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { auteurArticle2027, photoArticle2027 } from "@/app/[locale]/blog/_v2027/rendu-commun";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { GabaritActualite } from "@/components/article-v2/gabarits/GabaritActualite";
import { itemsPourJsonLd } from "@/components/content-gen/ArticleFaq";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import type { Releve } from "@/server/content-gen/blog/charger-releve";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";
import type { TocItem } from "@/components/seo/ArticleTOC";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";

export interface ApercuSiteProps {
  readonly view: BlogArticleView;
  readonly html: string | null;
  readonly tocItems: ReadonlyArray<TocItem>;
  readonly chapo: string | null;
  readonly tldr: string | null;
  readonly gabarit: GabaritArticle;
  /** Ville et relevé du gabarit (`donneesGabarit2027`), chargés par la fiche comme par la page publique. */
  readonly donnees?: { readonly villeNom: string | null; readonly releve: Releve | null };
  /** Chemin public de l'article, pour le bouton « Voir sur le site » (sans domaine). */
  readonly lienSite?: string | undefined;
}

export const MENTION_VOISINS = "Dans l'article en ligne : articles voisins";

/** Bouton « Voir sur le site » : nouvel onglet, lien sans fuite de référent. */
export function VoirSurLeSite({ lienSite }: { lienSite: string }) {
  return (
    <a
      className="cc-btn cc-btn-s cc-fiche-cible"
      href={lienSite}
      target="_blank"
      rel="noopener noreferrer"
    >
      Voir sur le site ↗
    </a>
  );
}

function decouperTitre(titre: string): { lead: string; em?: string } {
  const i = titre.indexOf(" : ");
  if (i > 0) return { lead: `${titre.slice(0, i)} :`, em: titre.slice(i + 3) };
  return { lead: titre };
}

/**
 * Article (hors actualité) : EXACTEMENT le composant de la page publique (`CorpsArticle2027`) avec le
 * même gabarit (`data-gabarit`). Aucune copie : signature, photo et choix du gabarit viennent de
 * `blog/_v2027/rendu-commun`, lu aussi par `blog/[slug]/page.tsx`. Lecture seule : ni JSON-LD, ni
 * voisins ; les liens vont vers le site public, jamais vers la console.
 */
function ArticleComme2027({ p }: { p: ApercuSiteProps }) {
  const { view } = p;
  // Même règle que la page publique : une question déjà dans le corps n'est pas répétée.
  const { restantes } = faqPageUnique(view.faqItems ?? [], p.html);
  return (
    <div className="cc-fiche-apercu">
      <CorpsArticle2027
        {...(p.gabarit ? { gabarit: p.gabarit, ...p.donnees } : {})}
        slug={view.slug}
        titre={view.title}
        chapo={p.chapo ?? ""}
        categorySlug={view.categorySlug}
        categorie={view.category}
        publieLe={view.publishedAt}
        majLe={view.updatedAt}
        lecture={view.readingTime}
        auteur={auteurArticle2027("fr")}
        html={p.html ?? ""}
        sommaire={p.tocItems.map((t) => ({ anchor: t.anchor, title: t.title }))}
        essentiel={p.tldr}
        faqItems={itemsPourJsonLd(restantes)}
        faqSansJsonLd
        photo={photoArticle2027(view, "fr")}
        jsonLd={[]}
        apercu
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: view.title, href: `/blog/${view.slug}` },
        ]}
        sources={view.citations}
        sourcesVerifiees={null}
        voisins={{ prev: null, next: null }}
        lies={[]}
        markdown={null}
        complements={{
          keyTakeaway: view.keyTakeaway,
          citation: <ArticleExpertQuote quote={view.expertQuote} locale="fr" />,
        }}
        fin={null}
      />
    </div>
  );
}

export function ApercuSite(p: ApercuSiteProps) {
  if (!p.view.isNews) return <ArticleComme2027 p={p} />;
  if (!gabaritsV2Actifs()) {
    return (
      <div className="cc-encart" role="status">
        <p>Aperçu indisponible : les nouveaux gabarits sont éteints.</p>
        {p.lienSite ? <VoirSurLeSite lienSite={p.lienSite} /> : null}
      </div>
    );
  }
  const view: BlogArticleView = {
    ...p.view,
    ...(p.view.featuredImage
      ? {}
      : {
          featuredImage: urlIllustrationArticle(p.view.categorySlug),
          featuredImageAlt: altIllustrationParCategorie(p.view.categorySlug),
        }),
  };
  const titre = decouperTitre(view.title);
  const byline = bylineAuteurArticle("fr");
  const pageUrl = p.lienSite ?? "/";

  if (view.isNews) {
    return (
      <div className="cc-fiche-apercu">
        <GabaritActualite
          locale="fr"
          slug={view.slug}
          titre={titre}
          titreComplet={view.title}
          chapo={p.chapo}
          categorie="Actualité IA"
          publieLe={null}
          misAJourLe={null}
          minutesLecture={null}
          source={null}
          photo={{
            src: view.featuredImage,
            alt: view.featuredImageAlt,
            photographerName: view.photographerName,
            photographerUrl: view.photographerUrl,
          }}
          tldr={p.tldr}
          pointCle={view.keyTakeaway}
          html={p.html}
          paragraphes={[]}
          tocItems={[...p.tocItems]}
          pageUrl={pageUrl}
          filAriane={[]}
          faqItems={view.faqItems}
          citations={[]}
          expertQuote={view.expertQuote}
          dateMiseAJourIso={null}
          bylineAuteur={byline}
          questionsAssociees={[]}
          suggestions={[]}
          precedentSuivant={{ prev: null, next: null }}
          jsonLd={[]}
        />
      </div>
    );
  }
}
