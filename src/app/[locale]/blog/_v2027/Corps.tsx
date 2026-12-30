import Link from "next/link";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildFaqJsonLd } from "@/lib/seo";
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
  Feuille2027,
  photoDeCarte,
  dateLaPlusRecente,
  dateLongue,
  hrefArticle,
  libelleRubrique,
  teinteDe,
  type CarteArticle2027,
  EtatVide,
} from "./commun";
import { illustrerCartes } from "./images-des-cartes";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";
import {
  FilB,
  GrilleB,
  Ico,
  ImgScene,
  MetaB,
  NuitB,
  QuestionsB,
  SpriteBlog,
  TitreB,
  VisuelB,
  sceneDe,
} from "./nv";

const ICONE_RUBRIQUE: Readonly<Record<string, string>> = {
  "blog-audits-ia": "i-audit",
  "blog-formations-ia": "i-form",
  "blog-implementations-ia": "i-cog",
  "blog-coaching-1-to-1": "i-talk",
  "blog-sites-web-augmentes": "i-web",
};
const LIBELLE_COURT: Readonly<Record<string, string>> = {
  "blog-audits-ia": "Audit",
  "blog-formations-ia": "Formations",
  "blog-implementations-ia": "Mise en place",
  "blog-coaching-1-to-1": "Coaching",
  "blog-sites-web-augmentes": "Sites web",
};
const ICONE_LOIN: Readonly<Record<string, string>> = {
  "/guide-ia": "i-book",
  "/glossaire": "i-abc",
  "/faq": "i-help",
  "/roi": "i-calc",
};
const SECTEURS_HUB = [
  { href: "/fr/secteurs/industrie_logistique", libelle: "Industrie" },
  { href: "/fr/secteurs/comptabilite_finance", libelle: "Comptabilité" },
  { href: "/fr/secteurs/juridique", libelle: "Juridique" },
  { href: "/fr/secteurs/sante_medecine", libelle: "Santé" },
  { href: "/fr/secteurs/commerce_retail", libelle: "Commerce" },
  { href: "/fr/secteurs/btp_immobilier", libelle: "Immobilier" },
];
const BESOINS_HUB = [
  { href: "/fr/blog/categorie/blog-audits-ia", libelle: "Auditer" },
  { href: "/fr/blog/categorie/blog-formations-ia", libelle: "Former" },
  { href: "/fr/blog/categorie/blog-implementations-ia", libelle: "Mettre en place" },
];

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
  const page = await illustrerCartes(index.slice(0, ARTICLES_PAR_PAGE_2027).map(carteDepuisVue));
  const [une, ...suite] = page;
  const totalPages = Math.max(1, Math.ceil(index.length / ARTICLES_PAR_PAGE_2027));
  const maj = dateLaPlusRecente(index.map(carteDepuisVue));
  const rubriques = RUBRIQUES_BLOG_2027;

  return (
    <CadrePage2027 cle="blog">
      <Feuille2027 />
      {/* Finitions propres à la page liste (grille alignée) : feuille à part, `blog.css` reste celle de la famille. */}
      <FeuillePage2027 cle="blog-liste" />
      <SpriteBlog />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin: "/blog",
            nom: "Le blog de l’IA en entreprise",
            bref: HUB_BLOG_2027.bref,
            majLe: maj,
          }),
          itemListBlog2027("/blog", "Articles du blog Axion-IA.com", page),
          buildFaqJsonLd({
            items: HUB_BLOG_2027.faq.map((x) => ({ question: x.q, answer: x.r })),
          }),
        ]}
      />
      {totalPages > 1 ? <link rel="next" href="/fr/blog/page/2" /> : null}
      <div className="bgp blog-pg">
        <div id="contenu-blog">
          <section className="band b-hero" aria-labelledby="hero-heading">
            <div className="in">
              <div>
                <FilB
                  items={[
                    { nom: "Accueil", href: "/" },
                    { nom: "Blog", href: "/blog" },
                  ]}
                />
                <h1 className="b-h1" id="hero-heading">
                  {HUB_BLOG_2027.h1.avant}
                  <em className="b-sou">{HUB_BLOG_2027.h1.accent}</em>
                </h1>
                <details className="b-brefd" data-m data-first open>
                  <summary>En bref</summary>
                  <p className="b-ap" id="axion-direct-answer" data-en-bref>
                    {HUB_BLOG_2027.bref}
                  </p>
                </details>
                <p className="b-pastille">{HUB_BLOG_2027.pastille}</p>
                <form className="b-rech get" role="search" action="/fr/recherche" method="get">
                  <label className="sr-only-l" htmlFor="b-q">
                    Rechercher un article
                  </label>
                  <Ico id="i-search" />
                  <input
                    id="b-q"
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
                  {rubriques.map((r) => (
                    <li key={r.slug}>
                      <Link
                        className={`b-chip tt-${r.teinte}`}
                        href={`/fr/blog/categorie/${r.slug}`}
                        prefetch={false}
                      >
                        <span className="pt" aria-hidden="true" />
                        {LIBELLE_COURT[r.slug] ?? r.libelle}
                      </Link>
                    </li>
                  ))}
                </ul>
                {maj ? (
                  <p className="b-majv">
                    Mis à jour le <time dateTime={maj}>{dateLongue(maj)}</time>
                  </p>
                ) : null}
              </div>
              {une ? (
                <article className="b-une">
                  <Link
                    className="b-img"
                    href={hrefArticle(une)}
                    prefetch={false}
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <VisuelB a={une} priorite />
                  </Link>
                  <div className="b-txt">
                    <h2 className={`b-kick tt-${teinteDe(une.categorySlug)}`}>
                      À la une · {libelleRubrique(une.categorySlug)}
                    </h2>
                    <h3 className="b-ut">
                      <Link href={hrefArticle(une)} prefetch={false}>
                        {une.titre}
                      </Link>
                    </h3>
                    {une.chapo ? <p className="b-chapo">{une.chapo}</p> : null}
                    <div className="b-lire">
                      <MetaB lecture={une.lecture} publieLe={une.publieLe} />
                      <Link
                        className="lien-fl"
                        href={hrefArticle(une)}
                        prefetch={false}
                        aria-label={`Lire l’article : ${une.titre}`}
                      >
                        Lire l’article <Ico id="i-arrow" />
                      </Link>
                    </div>
                    <UnsplashCreditTexte
                      photographerName={une.photo?.credit}
                      className="bl-credit"
                    />
                  </div>
                </article>
              ) : null}
            </div>
          </section>

          <section className="band sable" id="derniers" aria-labelledby="t-der">
            <div className="in">
              <TitreB avant="Les derniers " accent="articles" id="t-der" />
              {suite.length > 0 ? (
                <GrilleB articles={suite} />
              ) : (
                <EtatVide
                  titre="Les premiers articles arrivent"
                  texte="Le blog se remplit au fil des publications. Revenez très bientôt."
                  lien={false}
                />
              )}
              <p className="b-plus">
                {totalPages > 1 ? (
                  <Link className="btn-p" href="/fr/blog/page/2" prefetch={false}>
                    Voir les articles plus anciens <Ico id="i-arrow" />
                  </Link>
                ) : null}
                <Link className="lien-fl" href="/fr/blog/feed.xml" prefetch={false}>
                  <Ico id="i-rss" /> Suivre par RSS
                </Link>
              </p>
            </div>
          </section>

          <section className="band" id="rubriques" aria-labelledby="t-rub">
            <div className="in">
              <TitreB avant="Choisissez une " accent="rubrique" id="t-rub" />
              <ul className="b-rubs">
                {rubriques.map((r) => (
                  <li key={r.slug}>
                    <Link
                      className={`b-rub tt-${r.teinte}`}
                      href={`/fr/blog/categorie/${r.slug}`}
                      prefetch={false}
                    >
                      <span className="b-img">
                        <ImgScene scene={sceneDe(null, r.slug)} />
                      </span>
                      <span className="pc">
                        <Ico id={ICONE_RUBRIQUE[r.slug] ?? "i-cog"} />
                      </span>
                      <span className="tx">
                        <b>{r.libelle}</b>
                        <small>{r.appui}</small>
                        <span className="go">
                          Voir les articles <Ico id="i-arrow" />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="band sable" id="explorer" aria-labelledby="t-ex">
            <div className="in">
              <TitreB avant="Explorer par " accent="secteur" apres=" ou besoin" id="t-ex" />
              <div className="b-ex">
                <h3 className="b-ext">Par secteur</h3>
                <ul className="b-chips m-car">
                  {SECTEURS_HUB.map((s) => (
                    <li key={s.href}>
                      <Link className="b-chip" href={s.href} prefetch={false}>
                        {s.libelle}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="b-ex">
                <h3 className="b-ext">Par besoin</h3>
                <ul className="b-chips m-car">
                  {BESOINS_HUB.map((s) => (
                    <li key={s.href}>
                      <Link className="b-chip" href={s.href} prefetch={false}>
                        {s.libelle}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="band peche" id="loin" aria-labelledby="t-loin">
            <div className="in">
              <TitreB avant="Aller plus " accent="loin" id="t-loin" />
              <ul className="b-loin">
                {HUB_BLOG_2027.allerPlusLoin.map((l) => (
                  <li key={l.href}>
                    <Link href={`/fr${l.href}`} prefetch={false}>
                      <span className="ic">
                        <Ico id={ICONE_LOIN[l.href] ?? "i-book"} />
                      </span>
                      <span>
                        {l.titre}
                        <small>{l.appui}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="band" id="faq" aria-labelledby="t-faq">
            <div className="in">
              <TitreB avant="Questions sur le " accent="blog" id="t-faq" />
              <QuestionsB items={HUB_BLOG_2027.faq} />
            </div>
          </section>

          <NuitB
            depuis="blog"
            titre={{
              avant: "Du temps rendu à vos équipes, ",
              accent: "chez vous",
              apres: " ? Parlons-en.",
            }}
          />
        </div>
      </div>
    </CadrePage2027>
  );
}
