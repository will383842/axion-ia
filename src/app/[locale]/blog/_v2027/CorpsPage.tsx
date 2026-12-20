import Link from "next/link";
import { notFound } from "next/navigation";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { HUB_BLOG_2027, RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import { loadBlogIndexForView } from "@/server/content-gen/blog/loader";
import { blogPagePath } from "@/components/blog/BlogPagination";
import {
  AppelFinal2027,
  Feuille2027,
  Fleche,
  GrilleArticles,
  Heros2027,
  Pastilles,
  dateLaPlusRecente,
  pastillesRubriques,
} from "./commun";
import { ARTICLES_PAR_PAGE_2027, carteDepuisVue } from "./Corps";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";

const INDEX_MAX = 300;

/**
 * Page N (N ≥ 2) du hub /fr/blog en v2027 : mêmes articles, même découpage (20 par page) et mêmes adresses que
 * l'ancienne pagination. Corps serveur, aucun JavaScript client. Hors bornes : 404 franc, sauf au build stub
 * (la base y rend 0 article ; l'ISR repeuple, cf. GEO-061).
 */
export async function CorpsBlogPage2027({ page }: { page: number }) {
  const index = (await loadBlogIndexForView("fr")).slice(0, INDEX_MAX);
  const totalPages = Math.max(1, Math.ceil(index.length / ARTICLES_PAR_PAGE_2027));
  const auBuildStub = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
  if (page > totalPages && !auBuildStub) notFound();

  const debut = (page - 1) * ARTICLES_PAR_PAGE_2027;
  const cartes = index.slice(debut, debut + ARTICLES_PAR_PAGE_2027).map(carteDepuisVue);
  const maj = dateLaPlusRecente(cartes);
  const chemin = blogPagePath(page);
  const precedent = page - 1 === 1 ? "/fr/blog" : `/fr${blogPagePath(page - 1)}`;

  return (
    <CadrePage2027 cle="blog">
      <Feuille2027 />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin,
            nom: `Le blog de l’IA en entreprise, page ${page}`,
            bref: HUB_BLOG_2027.bref,
            majLe: maj,
          }),
          itemListBlog2027(chemin, `Articles du blog Axion-IA.com, page ${page}`, cartes, debut),
        ]}
      />
      <link rel="prev" href={precedent} />
      {page < totalPages ? <link rel="next" href={`/fr${blogPagePath(page + 1)}`} /> : null}
      <Heros2027
        fond="ivoire"
        retour={false}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: `Page ${page}`, href: chemin },
        ]}
        titre={{ avant: "Le blog de l’IA en ", accent: "entreprise", apres: ` · page ${page}` }}
        bref={HUB_BLOG_2027.bref}
        maj={maj}
        bas={
          <Pastilles
            etiquette="Rubriques du blog"
            items={pastillesRubriques(RUBRIQUES_BLOG_2027)}
          />
        }
      />

      <Section fond="sable" id="articles" etiquette="t-art">
        <Titre
          niveau={2}
          texte={{ avant: "Les articles, ", accent: `page ${page}`, apres: ` sur ${totalPages}` }}
          id="t-art"
        />
        {cartes.length > 0 ? (
          <GrilleArticles articles={cartes} />
        ) : (
          <p>Les articles de cette page arrivent bientôt.</p>
        )}
        <nav className="bl-plus" aria-label="Pagination du blog">
          <Link className="p27-btn" href={precedent} prefetch={false}>
            Articles plus récents <Fleche />
          </Link>
          {page < totalPages ? (
            <Link className="p27-btn" href={`/fr${blogPagePath(page + 1)}`} prefetch={false}>
              Articles plus anciens <Fleche />
            </Link>
          ) : null}
        </nav>
      </Section>

      <AppelFinal2027 depuis="blog" />
    </CadrePage2027>
  );
}
