import Link from "next/link";
import { notFound } from "next/navigation";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { HUB_BLOG_2027, RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import { loadBlogIndexForView } from "@/server/content-gen/blog/loader";
import { blogPagePath, paginationWindow } from "@/components/blog/BlogPagination";
import {
  AppelFinal2027,
  Feuille2027,
  GrilleArticles,
  Heros2027,
  Pastilles,
  dateLaPlusRecente,
  pastillesRubriques,
  EtatVide,
} from "./commun";
import { ARTICLES_PAR_PAGE_2027, carteDepuisVue } from "./Corps";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";

const INDEX_MAX = 300;

function PictoLoupe() {
  return (
    <svg
      className="bl-ico"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}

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
          <>
            <form className="bl-rech" role="search" action="/fr/recherche" method="get">
              <label className="bl-sr" htmlFor="bl-q-page">
                Rechercher un article
              </label>
              <PictoLoupe />
              <input
                id="bl-q-page"
                name="q"
                type="search"
                placeholder="Un mot, un sujet"
                autoComplete="off"
              />
              <button className="p27-btn" type="submit">
                Chercher
              </button>
            </form>
            <Pastilles
              etiquette="Rubriques du blog"
              items={pastillesRubriques(RUBRIQUES_BLOG_2027)}
            />
          </>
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
          <EtatVide
            titre="Cette page se remplit"
            texte="Les articles de cette page arrivent bientôt. Le reste du blog est déjà en ligne."
          />
        )}
        <nav className="bl-pages" aria-label="Pagination des articles">
          <ul>
            {page > 1 ? (
              <li>
                <Link className="bl-pg" rel="prev" href={precedent} prefetch={false}>
                  <span aria-hidden="true">← </span>Précédent
                </Link>
              </li>
            ) : null}
            {paginationWindow(page, totalPages).map((item, i) =>
              item === "ellipsis" ? (
                <li key={`e${i}`} aria-hidden="true" className="bl-pg-sep">
                  …
                </li>
              ) : (
                <li key={item}>
                  {item === page ? (
                    <span className="bl-pg bl-pg--cur" aria-current="page">
                      {item}
                    </span>
                  ) : (
                    <Link className="bl-pg" href={`/fr${blogPagePath(item)}`} prefetch={false}>
                      {item}
                    </Link>
                  )}
                </li>
              ),
            )}
            {page < totalPages ? (
              <li>
                <Link
                  className="bl-pg"
                  rel="next"
                  href={`/fr${blogPagePath(page + 1)}`}
                  prefetch={false}
                >
                  Suivant<span aria-hidden="true"> →</span>
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
      </Section>

      <AppelFinal2027 depuis="blog" />
    </CadrePage2027>
  );
}
