import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  getAllBlogCompanySizeSlugs,
  getAllBlogSectorSlugs,
  getAllBlogServiceTypeSlugs,
  getBlogPostsByCompanySize,
  getBlogPostsBySector,
  getBlogPostsByServiceType,
  getCompanySizeLabel,
  getSectorLabel,
  getServiceTypeLabel,
} from "@/content/blog";
import { HUB_BLOG_2027, RUBRIQUES_BLOG_2027, SEUIL_FACETTE } from "@/content/contenu-2027/blog";
import { loadBlogIndexForView } from "@/server/content-gen/blog/loader";
import { chapoDeRepli } from "@/server/content-gen/shared/sources-et-chapo";
import {
  AppelFinal2027,
  Feuille2027,
  Fleche,
  GrilleArticles,
  Heros2027,
  ImageRubrique,
  MetaLecture,
  Pastilles,
  PictoRss,
  dateLaPlusRecente,
  hrefArticle,
  libelleRubrique,
  pastillesRubriques,
  photoDeCarte,
  teinteDe,
  type CarteArticle2027,
} from "./commun";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";

/** Même taille de page que l'ancien hub : la pagination `/blog/page/N` reste cohérente (aucun article perdu). */
export const ARTICLES_PAR_PAGE_2027 = 20;
const INDEX_MAX = 300;

export function carteDepuisVue(v: {
  slug: string;
  title: string;
  excerpt: string;
  metaDescription?: string | null;
  publishedAt: string;
  updatedAt: string | null;
  readingTime: string;
  categorySlug: string | null;
  featuredImage?: string | null;
  featuredImageAlt?: string | null;
  photographerName?: string | null;
  photographerUrl?: string | null;
}): CarteArticle2027 {
  const photo = photoDeCarte(
    v.featuredImage,
    v.featuredImageAlt,
    v.title,
    v.photographerName,
    v.photographerUrl,
  );
  return {
    slug: v.slug,
    titre: v.title,
    chapo: chapoDeRepli(v.excerpt, v.metaDescription),
    publieLe: v.publishedAt,
    majLe: v.updatedAt,
    lecture: v.readingTime,
    categorySlug: v.categorySlug,
    route: "blog",
    ...(photo ? { photo } : {}),
  };
}

/** Facettes liables : seulement celles qui comptent au moins SEUIL_FACETTE articles (sinon 404 ou page vide). */
export function facettesLiables() {
  const secteurs = getAllBlogSectorSlugs()
    .filter((s) => getBlogPostsBySector(s).length >= SEUIL_FACETTE)
    .map((s) => ({ href: `/fr/blog/secteur/${s}`, libelle: getSectorLabel(s, "fr") }));
  const tailles = getAllBlogCompanySizeSlugs()
    .filter((s) => getBlogPostsByCompanySize(s).length >= SEUIL_FACETTE)
    .map((s) => ({ href: `/fr/blog/taille/${s}`, libelle: getCompanySizeLabel(s, "fr") }));
  const besoins = getAllBlogServiceTypeSlugs()
    .filter((s) => getBlogPostsByServiceType(s).length >= SEUIL_FACETTE)
    .map((s) => ({ href: `/fr/blog/service/${s}`, libelle: getServiceTypeLabel(s, "fr") }));
  return { secteurs, tailles, besoins };
}

/** Hub /fr/blog (page 1) v2027 : corps serveur, aucun JavaScript client. Les articles viennent de l'index existant. */
export async function CorpsBlog2027() {
  const index = (await loadBlogIndexForView("fr")).slice(0, INDEX_MAX);
  const page = index.slice(0, ARTICLES_PAR_PAGE_2027).map(carteDepuisVue);
  const [une, ...suite] = page;
  const totalPages = Math.max(1, Math.ceil(index.length / ARTICLES_PAR_PAGE_2027));
  const maj = dateLaPlusRecente(index.map(carteDepuisVue));
  const facettes = facettesLiables();
  const aDesFacettes = facettes.secteurs.length + facettes.besoins.length > 0;
  const rubriques = RUBRIQUES_BLOG_2027;

  return (
    <CadrePage2027 cle="blog">
      <Feuille2027 />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin: "/blog",
            nom: "Le blog de l’IA en entreprise",
            bref: HUB_BLOG_2027.bref,
            majLe: maj,
          }),
          itemListBlog2027("/blog", "Articles du blog Axion-IA.com", page),
        ]}
      />
      {totalPages > 1 ? <link rel="next" href="/fr/blog/page/2" /> : null}
      <Heros2027
        fond="ivoire"
        retour={false}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
        ]}
        titre={HUB_BLOG_2027.h1}
        bref={HUB_BLOG_2027.bref}
        maj={maj}
        bas={
          <>
            <p className="bl-pastille">{HUB_BLOG_2027.pastille}</p>
            <form className="bl-rech" role="search" action="/fr/recherche" method="get">
              <label className="bl-sr" htmlFor="bl-q">
                Rechercher un article
              </label>
              <input
                id="bl-q"
                name="q"
                type="search"
                placeholder="Un mot, un sujet"
                autoComplete="off"
              />
              <button className="p27-btn" type="submit">
                Chercher
              </button>
            </form>
            <Pastilles etiquette="Rubriques du blog" items={pastillesRubriques(rubriques)} />
          </>
        }
        droite={
          une ? (
            <article className="bl-une">
              <Link
                className="bl-img"
                href={hrefArticle(une)}
                prefetch={false}
                tabIndex={-1}
                aria-hidden="true"
              >
                <ImageRubrique categorySlug={une.categorySlug} priorite />
              </Link>
              <div className="bl-txt">
                <h2 className={`bl-kick bl-tt--${teinteDe(une.categorySlug)}`}>
                  À la une · {libelleRubrique(une.categorySlug)}
                </h2>
                <h3 className="bl-ut">
                  <Link href={hrefArticle(une)} prefetch={false}>
                    {une.titre}
                  </Link>
                </h3>
                {une.chapo ? <p className="bl-chapo bl-chapo--une">{une.chapo}</p> : null}
                <div className="bl-lire">
                  <MetaLecture lecture={une.lecture} publieLe={une.publieLe} />
                  <Link
                    className="bl-lien"
                    href={hrefArticle(une)}
                    prefetch={false}
                    aria-label={`Lire l’article : ${une.titre}`}
                  >
                    Lire l’article <Fleche />
                  </Link>
                </div>
              </div>
            </article>
          ) : null
        }
      />

      <Section fond="sable" id="derniers" etiquette="t-der">
        <Titre niveau={2} texte={{ avant: "Les derniers ", accent: "articles" }} id="t-der" />
        {suite.length > 0 ? (
          <GrilleArticles articles={suite} />
        ) : (
          <p>Les premiers articles arrivent bientôt.</p>
        )}
        <p className="bl-plus">
          {totalPages > 1 ? (
            <Link className="p27-btn" href="/fr/blog/page/2" prefetch={false}>
              Voir les articles plus anciens <Fleche />
            </Link>
          ) : null}
          <Link className="bl-lien" href="/fr/blog/feed.xml" prefetch={false}>
            <PictoRss /> Suivre par RSS
          </Link>
        </p>
      </Section>

      <Section id="rubriques" etiquette="t-rub">
        <Titre niveau={2} texte={{ avant: "Choisissez une ", accent: "rubrique" }} id="t-rub" />
        <ul className="bl-rubs">
          {rubriques.map((r) => (
            <li key={r.slug}>
              <Link
                className={`bl-rub bl-tt--${r.teinte}`}
                href={`/fr/blog/categorie/${r.slug}`}
                prefetch={false}
              >
                <span className="bl-img" aria-hidden="true">
                  <ImageRubrique categorySlug={r.slug} />
                </span>
                <b>{r.libelle}</b>
                <small>{r.appui}</small>
                <span className="bl-go">
                  Voir les articles <Fleche />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="bl-plus">
          <Link className="bl-lien" href="/fr/blog/categorie" prefetch={false}>
            Vue d’ensemble des rubriques
          </Link>
        </p>
      </Section>

      {aDesFacettes ? (
        <Section fond="sable" id="explorer" etiquette="t-ex">
          <Titre
            niveau={2}
            texte={{ avant: "Explorer par ", accent: "secteur", apres: " ou besoin" }}
            id="t-ex"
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
        </Section>
      ) : null}

      <Section fond="peche" id="loin" etiquette="t-loin">
        <Titre niveau={2} texte={{ avant: "Aller plus ", accent: "loin" }} id="t-loin" />
        <ul className="bl-loin">
          {HUB_BLOG_2027.allerPlusLoin.map((l) => (
            <li key={l.href}>
              <Link href={`/fr${l.href}`} prefetch={false}>
                <b>{l.titre}</b>
                <small>{l.appui}</small>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="faq" etiquette="t-faq">
        <Titre niveau={2} texte={{ avant: "Questions sur le ", accent: "blog" }} id="t-faq" />
        <Faq id="faq-blog" questions={HUB_BLOG_2027.faq} />
      </Section>

      <AppelFinal2027 depuis="blog" />
    </CadrePage2027>
  );
}
