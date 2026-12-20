// Aperçu d'un contenu avec le gabarit du site (lot L5). Composant SERVEUR, aucun JavaScript client.
// Le corps reçu est DÉJÀ assaini par `vue-depuis-job.ts` / `lire-fiche.ts` (chaîne de l'aperçu) :
// ce composant ne pose jamais de HTML qui n'en vienne pas.
//
// Les blocs qui dépendent d'articles voisins (précédent/suivant, questions associées, suggestions)
// sont laissés vides : la mention en bas de page le dit. Pas de JSON-LD (console en noindex).
// Le gabarit rend le seul <h1> de la page ; pas de <main> (le cadre en pose un).

import { ArticleGabarit } from "@/components/article-v2/ArticleGabarit";
import { GabaritActualite } from "@/components/article-v2/gabarits/GabaritActualite";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";
import type { TocItem } from "@/components/seo/ArticleTOC";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { AUTEUR_ARTICLE } from "@/lib/blog/auteur-article";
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

export function ApercuSite(p: ApercuSiteProps) {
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

  return (
    <div className="cc-fiche-apercu">
      <ArticleGabarit
        gabarit={p.gabarit}
        view={view}
        locale="fr"
        html={p.html}
        blocs={p.html ? null : []}
        tocItems={[...p.tocItems]}
        pageUrl={pageUrl}
        chapo={p.chapo}
        titre={titre}
        tldr={p.tldr}
        filAriane={[]}
        auteurHref={AUTEUR_ARTICLE.chemin}
        bylineAuteur={byline}
        emettreJsonLdAuteur={false}
        sourcesVerifiees={null}
        villeAncree={null}
        precedentSuivant={{ prev: null, next: null }}
        questionsAssociees={[]}
        suggestions={[]}
        themeEncart={null}
        jsonLd={[]}
      />
    </div>
  );
}
