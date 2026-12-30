/**
 * Page N (N ≥ 2) du blog v2027, « le folio » : le numéro de page est le visuel (grand chiffre posé sur la une de la
 * page), chaque carte porte son rang dans le blog. Corps SERVEUR, aucun JavaScript client.
 * Mêmes articles, même découpage (20 par page) et mêmes adresses qu'avant. Hors bornes : 404 franc, sauf au build
 * stub (la base y rend 0 article ; l'ISR repeuple, cf. GEO-061).
 * Styles : `blog.css` (famille, classes `b-`) + `blog-page.css` (propre à cette page, classes `bp-`).
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { blogPagePath, paginationWindow } from "@/components/blog/BlogPagination";
import { RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import { loadBlogIndexForView } from "@/server/content-gen/blog/loader";
import {
  Feuille2027,
  ImagePhoto,
  dateLaPlusRecente,
  hrefArticle,
  jourIso,
  libelleRubrique,
  teinteDe,
  type CarteArticle2027,
} from "../../../_v2027/commun";
import { ARTICLES_PAR_PAGE_2027, carteDepuisVue } from "../../../_v2027/Corps";
import { illustrerCartes } from "../../../_v2027/images-des-cartes";
import { collectionBlog2027, itemListBlog2027 } from "../../../_v2027/jsonld-2027";
import { FilB, Ico, MetaB, NuitB, SpriteBlog, TitreB } from "../../../_v2027/nv";
import { typo } from "../../../../presse/_v2027/Morceaux";
import { scenesVariees, type SceneListe } from "./scenes-variees";

const INDEX_MAX = 300;
/** Cartes larges de la grille (rang dans la liste sous la une) : elles cassent l'alignement des rangées. */
const LARGES = new Set([0, 9]);

/** Réponse courte de la page, propre à chaque numéro (citée par les moteurs de réponse). `plage` est nulle sans article. */
export function brefPageBlog2027(
  page: number,
  plage: { de: number; a: number; total: number } | null,
): string {
  const articles = plage
    ? `les articles ${plage.de} à ${plage.a} sur ${plage.total}`
    : "les articles";
  return `Page ${page} du blog d’Axion-IA.com : ${articles}, du plus récent au plus ancien. Des guides, des analyses et des définitions pour les dirigeants qui veulent de meilleures marges et des charges plus légères, avec l’IA comme moyen.`;
}

function Visuel({
  a,
  scene,
  priorite = false,
}: {
  a: CarteArticle2027;
  scene: SceneListe | null;
  priorite?: boolean;
}) {
  if (a.photo) return <ImagePhoto photo={a.photo} priorite={priorite} classe="b-ph" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- illustration SVG statique, dimensions fixes (CLS = 0)
    <img
      className="b-ph"
      src={`/refonte/pages/blog/scene-${scene ?? "implementation"}.svg`}
      width={1200}
      height={675}
      alt=""
      decoding="async"
      {...(priorite ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
    />
  );
}

function Carte({
  a,
  scene,
  rang,
  large,
}: {
  a: CarteArticle2027;
  scene: SceneListe | null;
  rang: number;
  large: boolean;
}) {
  const href = hrefArticle(a);
  return (
    <article className={large ? "b-card bp-card bp-card--large" : "b-card bp-card"}>
      <Link className="b-img" href={href} prefetch={false} tabIndex={-1} aria-hidden="true">
        <Visuel a={a} scene={scene} />
      </Link>
      <div className="b-txt">
        <p className={`b-kick tt-${teinteDe(a.categorySlug)}`}>
          <span className="bp-rang" aria-hidden="true">
            {rang}
          </span>
          {libelleRubrique(a.categorySlug)}
        </p>
        <h3 className="b-ct">
          <Link href={href} prefetch={false}>
            {typo(a.titre)}
          </Link>
        </h3>
        {a.chapo ? <p className="b-chapo">{a.chapo}</p> : null}
        <MetaB lecture={a.lecture} publieLe={a.publieLe} />
        <UnsplashCreditTexte photographerName={a.photo?.credit} className="bl-credit" />
      </div>
    </article>
  );
}

export async function CorpsBlogPage2027({ page }: { page: number }) {
  const index = (await loadBlogIndexForView("fr")).slice(0, INDEX_MAX);
  const totalPages = Math.max(1, Math.ceil(index.length / ARTICLES_PAR_PAGE_2027));
  const auBuildStub = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
  if (page > totalPages && !auBuildStub) notFound();

  const debut = (page - 1) * ARTICLES_PAR_PAGE_2027;
  const cartes = await illustrerCartes(
    index.slice(debut, debut + ARTICLES_PAR_PAGE_2027).map(carteDepuisVue),
  );
  const scenes = scenesVariees(cartes);
  const [une, ...suite] = cartes;
  const maj = dateLaPlusRecente(cartes);
  const chemin = blogPagePath(page);
  const precedent = page - 1 === 1 ? "/fr/blog" : `/fr${blogPagePath(page - 1)}`;
  const suivant = page < totalPages ? `/fr${blogPagePath(page + 1)}` : null;
  // Pas de fourchette « articles X à Y sur Z » sans carte (page au-delà du total, au build stub).
  const bref = brefPageBlog2027(
    page,
    cartes.length > 0 ? { de: debut + 1, a: debut + cartes.length, total: index.length } : null,
  );

  return (
    <CadrePage2027 cle="blog">
      <Feuille2027 />
      <FeuillePage2027 cle="blog-page" />
      <SpriteBlog />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin,
            nom: `Le blog de l’IA en entreprise, page ${page}`,
            bref,
            majLe: maj,
          }),
          itemListBlog2027(chemin, `Articles du blog Axion-IA.com, page ${page}`, cartes, debut),
        ]}
      />
      <link rel="prev" href={precedent} />
      {suivant ? <link rel="next" href={suivant} /> : null}
      <div className="bgp blog-pg bp">
        <section className="band b-hero bp-hero" aria-labelledby="hero-heading">
          <div className="in">
            <div className="bp-tete">
              <FilB
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "Blog", href: "/blog" },
                  { nom: `Page ${page}`, href: chemin },
                ]}
              />
              <h1 className="b-h1" id="hero-heading">
                Le blog de l’IA en <em className="b-sou">entreprise</em>, page {page}
              </h1>
              <p className="bp-appui">
                {cartes.length > 0
                  ? `Les articles ${debut + 1} à ${debut + cartes.length}, du plus récent au plus ancien.`
                  : "Cette page se remplit au fil des publications."}
              </p>
            </div>
            <div className="bp-une">
              {une ? (
                <article className="b-une">
                  <Link
                    className="b-img"
                    href={hrefArticle(une)}
                    prefetch={false}
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <Visuel a={une} scene={scenes[0] ?? null} priorite />
                  </Link>
                  <div className="b-txt">
                    <h2 className={`b-kick tt-${teinteDe(une.categorySlug)}`}>
                      En tête de page · {libelleRubrique(une.categorySlug)}
                    </h2>
                    <h3 className="b-ut">
                      <Link href={hrefArticle(une)} prefetch={false}>
                        {typo(une.titre)}
                      </Link>
                    </h3>
                    <UnsplashCreditTexte
                      photographerName={une.photo?.credit}
                      className="bl-credit"
                    />
                  </div>
                </article>
              ) : (
                <div className="bp-vide">
                  <p>Les articles de cette page arrivent bientôt.</p>
                </div>
              )}
              <p className="bp-folio" aria-hidden="true">
                <b>{page}</b>
                <span>
                  page {page} sur {totalPages}
                </span>
              </p>
            </div>
            <div className="bp-actions">
              {une ? (
                <Link
                  className="btn-p"
                  href={hrefArticle(une)}
                  prefetch={false}
                  aria-label={`Lire l’article : ${une.titre}`}
                >
                  Lire cet article <Ico id="i-arrow" />
                </Link>
              ) : (
                <Link className="btn-p" href="/fr/blog" prefetch={false}>
                  Voir le blog <Ico id="i-arrow" />
                </Link>
              )}
              <Link className="lien-fl bp-retour" href={precedent} prefetch={false}>
                <Ico id="i-back" /> Page précédente
              </Link>
            </div>
          </div>
        </section>

        <section className="band sable bp-liste" id="articles" aria-labelledby="t-art">
          <div className="in">
            <div className="bp-entete">
              <TitreB
                avant="Les articles, "
                accent={`page ${page}`}
                apres={` sur ${totalPages}`}
                id="t-art"
              />
              <p className="bp-bref" id="axion-direct-answer" data-en-bref>
                {bref}
              </p>
            </div>
            {suite.length > 0 ? (
              <ol className="bp-grille" start={debut + 2}>
                {suite.map((a, i) => (
                  <li
                    key={a.slug}
                    className={LARGES.has(i) ? "bp-large" : undefined}
                    data-t={a.titre}
                    data-d={jourIso(a.publieLe) ?? ""}
                  >
                    <Carte
                      a={a}
                      scene={scenes[i + 1] ?? null}
                      rang={debut + i + 2}
                      large={LARGES.has(i)}
                    />
                  </li>
                ))}
              </ol>
            ) : null}
            <nav className="bp-pages" aria-label="Pagination des articles">
              <Link className="bp-pg bp-pg--voisin" rel="prev" href={precedent} prefetch={false}>
                <Ico id="i-back" /> Précédent
              </Link>
              <ul>
                {paginationWindow(page, totalPages).map((item, i) =>
                  item === "ellipsis" ? (
                    <li key={`e${i}`} aria-hidden="true" className="bp-pg-sep">
                      …
                    </li>
                  ) : (
                    <li key={item}>
                      {item === page ? (
                        <span className="bp-pg bp-pg--cur" aria-current="page">
                          <span className="sr">Page </span>
                          {item}
                        </span>
                      ) : (
                        <Link
                          className="bp-pg"
                          href={item === 1 ? "/fr/blog" : `/fr${blogPagePath(item)}`}
                          prefetch={false}
                        >
                          <span className="sr">Page </span>
                          {item}
                        </Link>
                      )}
                    </li>
                  ),
                )}
              </ul>
              {suivant ? (
                <Link
                  className="bp-pg bp-pg--voisin bp-pg--suite"
                  rel="next"
                  href={suivant}
                  prefetch={false}
                >
                  Suivant <Ico id="i-arrow" />
                </Link>
              ) : (
                <span className="bp-pg-fin">Fin du blog</span>
              )}
            </nav>
          </div>
        </section>

        <section className="band peche bp-chercher" aria-labelledby="t-cher">
          <div className="in">
            <TitreB avant="Aller droit à " accent="votre sujet" id="t-cher" />
            <form className="b-rech get" role="search" action="/fr/recherche" method="get">
              <label className="sr-only-l" htmlFor="bp-q">
                Rechercher un article
              </label>
              <Ico id="i-search" />
              <input
                id="bp-q"
                name="q"
                type="search"
                placeholder="Un mot, un sujet"
                autoComplete="off"
              />
              <button className="go" type="submit">
                Chercher
              </button>
            </form>
            <ul className="b-chips m-car" aria-label="Rubriques du blog">
              {RUBRIQUES_BLOG_2027.map((r) => (
                <li key={r.slug}>
                  <Link
                    className={`b-chip tt-${r.teinte}`}
                    href={`/fr/blog/categorie/${r.slug}`}
                    prefetch={false}
                  >
                    <span className="pt" aria-hidden="true" />
                    {r.libelle}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <NuitB depuis="blog" titre={{ avant: "De la lecture à ", accent: "vos marges" }} />
      </div>
    </CadrePage2027>
  );
}
