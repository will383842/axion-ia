import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { getBlogCategoryLabel, getBlogPostsByCategory } from "@/content/transversal";
import { RUBRIQUES_BLOG_2027, rubrique2027 } from "@/content/contenu-2027/blog";
import { getDbArticlesByCategorySlug } from "@/server/content-gen/blog/category-loader";
import { blogCategoryLabel } from "@/server/content-gen/lib/category-mapper";
import {
  AppelFinal2027,
  Feuille2027,
  Fleche,
  GrilleArticles,
  Heros2027,
  ImageRubrique,
  Pastilles,
  dateLaPlusRecente,
  pastillesRubriques,
  photoDeCarte,
  type CarteArticle2027,
  EtatVide,
} from "./commun";
import { facettesLiables } from "./Corps";
import { FiltreRubrique } from "./FiltreRubrique";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";

/** Articles d'une rubrique : mêmes sources que l'ancienne page (base d'abord, puis fichiers). */
export async function articlesDeRubrique(slug: string): Promise<CarteArticle2027[]> {
  const fichiers: CarteArticle2027[] = getBlogPostsByCategory(slug).map((p) => ({
    slug: p.slug,
    titre: p.fr.title,
    chapo: p.fr.excerpt,
    publieLe: p.publishedAt,
    lecture: p.readingTime,
    categorySlug: slug,
    route: "blog",
  }));
  const base: CarteArticle2027[] = (await getDbArticlesByCategorySlug(slug, "fr")).map((a) => {
    const photo = photoDeCarte(
      a.featuredImage,
      a.featuredImageAlt,
      a.title,
      a.photographerName,
      a.photographerUrl,
    );
    return {
      slug: a.slug,
      titre: a.title,
      chapo: a.excerpt,
      publieLe: a.publishedAt,
      lecture: a.readingTime,
      categorySlug: slug,
      route: a.route,
      ...(photo ? { photo } : {}),
    };
  });
  return [...base, ...fichiers];
}

export function libelleDeLaRubrique(slug: string): string | null {
  return rubrique2027(slug)?.libelle ?? getBlogCategoryLabel(slug) ?? blogCategoryLabel(slug, "fr");
}

/** Rubrique du blog v2027 : corps serveur, aucun JavaScript client.. */
export async function CorpsRubrique2027({ slug }: { slug: string }) {
  const r = rubrique2027(slug);
  const libelle = libelleDeLaRubrique(slug) ?? "Rubrique";
  const articles = await articlesDeRubrique(slug);
  const maj = dateLaPlusRecente(articles);
  const bref =
    r?.bref ??
    `Les articles de la rubrique ${libelle} du blog d’Axion-IA.com réunissent des méthodes et des cas d’usage concrets pour décider quoi faire de l’IA dans votre entreprise.`;
  const chemin = `/blog/categorie/${slug}`;
  const facettes = facettesLiables();
  const aDesFacettes = facettes.secteurs.length + facettes.besoins.length > 0;
  const fond = r?.teinte === "brique" ? "brique" : "mocha";

  return (
    <CadrePage2027 cle="blog-rubrique">
      <Feuille2027 />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin,
            nom: r ? r.h1.avant + r.h1.accent + (r.h1.apres ?? "") : libelle,
            bref,
            majLe: maj,
          }),
          itemListBlog2027(chemin, `Articles : ${libelle}`, articles),
        ]}
      />
      <Heros2027
        fond={fond}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: libelle, href: chemin },
        ]}
        titre={r ? r.h1 : `${libelle} : les articles`}
        bref={bref}
        maj={maj}
        bas={
          r ? (
            <p className="bl-act">
              <Link
                className="p27-btn bl-btn-clair"
                href={`/fr${r.prestation.href}`}
                prefetch={false}
              >
                {r.prestation.libelle} <Fleche />
              </Link>
            </p>
          ) : null
        }
        droite={
          <ImageRubrique
            categorySlug={slug}
            priorite
            decorative={false}
            classe="bl-ph bl-ph--hero"
          />
        }
      />

      <Section fond="sable" id="articles" etiquette="t-art">
        <Titre
          niveau={2}
          texte={{ avant: "Tous les articles ", accent: "de la rubrique" }}
          id="t-art"
        />
        {articles.length > 1 ? <FiltreRubrique grilleId="grille-rubrique" /> : null}
        {articles.length > 0 ? (
          <GrilleArticles articles={articles} id="grille-rubrique" />
        ) : (
          <EtatVide
            titre="Cette rubrique se remplit"
            texte="Les premiers articles de cette rubrique arrivent bientôt. Le reste du blog est déjà en ligne."
          />
        )}
      </Section>

      {aDesFacettes ? (
        <Section id="affiner" etiquette="t-aff">
          <Titre
            niveau={2}
            texte={{ avant: "Affiner par ", accent: "secteur", apres: " ou besoin" }}
            id="t-aff"
          />
          {facettes.secteurs.length > 0 ? (
            <>
              <h3 className="bl-ext">Par secteur</h3>
              <Pastilles etiquette="Secteurs" items={facettes.secteurs} />
            </>
          ) : null}
          {facettes.besoins.length > 0 ? (
            <>
              <h3 className="bl-ext">Par besoin</h3>
              <Pastilles etiquette="Besoins" items={facettes.besoins} />
            </>
          ) : null}
          <h3 className="bl-ext">Autres rubriques</h3>
          <Pastilles
            etiquette="Autres rubriques du blog"
            items={pastillesRubriques(
              RUBRIQUES_BLOG_2027.filter((x) => x.slug !== slug),
              slug,
            )}
          />
        </Section>
      ) : (
        <Section id="affiner" etiquette="t-aff">
          <h2 className="bl-ext" id="t-aff">
            Autres rubriques
          </h2>
          <Pastilles
            etiquette="Autres rubriques du blog"
            items={pastillesRubriques(
              RUBRIQUES_BLOG_2027.filter((x) => x.slug !== slug),
              slug,
            )}
          />
        </Section>
      )}

      {r ? (
        <Section id="faq" etiquette="t-faq">
          <Titre
            niveau={2}
            texte={r.faqTitre ?? { avant: "Questions sur ", accent: "cette rubrique" }}
            id="t-faq"
          />
          <Faq id="faq-rubrique" questions={r.faq} />
        </Section>
      ) : null}

      <AppelFinal2027 depuis="blog-rubrique" />
    </CadrePage2027>
  );
}
