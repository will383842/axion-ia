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

import { getVille } from "@/content/villes";
import { CorpsActualite2027 } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { CorpsGuide2027 } from "@/app/[locale]/guides/[slug]/_v2027/Corps";
import { CorpsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { lienVilleComplement } from "@/app/[locale]/blog/_v2027/href-ville";
import {
  auteurArticle2027,
  donneesGabarit2027,
  gabarit2027,
  photoArticle2027,
} from "@/app/[locale]/blog/_v2027/rendu-commun";
import { itemsPourJsonLd } from "@/components/content-gen/ArticleFaq";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import {
  actualiteDepuisJob,
  guideDepuisJob,
  routeDuJob,
  type JobApercu,
} from "@/features/console-contenus/fiche/donnees-apercu";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { franciserAlts } from "@/server/content-gen/blog/transformations";
import { chapoDeRepli } from "@/server/content-gen/shared/sources-et-chapo";

export type { JobApercu };

export async function RenduApercu({ job }: { job: JobApercu }) {
  const donnees = routeDuJob(job);
  const { route, slug } = donnees;
  const { view, html, tocItems, chapo, tldr } = donnees.vue;

  if (route === "actualites") {
    return <CorpsActualite2027 t={actualiteDepuisJob(job, donnees)} slug={slug} apercu />;
  }

  if (route === "guides") {
    return <CorpsGuide2027 guide={guideDepuisJob(job, donnees)} slug={slug} apercu sansDates />;
  }

  const corpsFinal = prefixerLiensInternes(franciserAlts(html, view.title), "fr");
  const gabarit = gabaritsV2Actifs() ? gabarit2027(job, corpsFinal, view.title) : undefined;
  // Ville et relevé du gabarit : le même chargeur que la page publique (lecture seule).
  const donneesGabarit = gabarit ? await donneesGabarit2027(gabarit, view) : null;
  const { restantes, jsonLd: faqCorps } = faqPageUnique(view.faqItems, corpsFinal, null);
  const ville = view.villeSlug ? getVille(view.villeSlug) : undefined;
  return (
    <CorpsArticle2027
      {...(gabarit ? { gabarit, ...donneesGabarit } : {})}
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
