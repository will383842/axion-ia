/**
 * Vue d'ensemble des rubriques du blog v2027 (/fr/blog/categorie), « l'éventail » : les cinq rubriques tenues en
 * main comme cinq cartes, puis une grille de tailles inégales où chaque rubrique s'ouvre par la question du dirigeant.
 * Corps SERVEUR, aucun JavaScript client. Styles : `blog.css` (famille) + `blog-rubriques.css` (classes `br-`).
 */
import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import { buildFaqJsonLd, SITE_URL } from "@/lib/seo";
import {
  getBlogCategoryCounts,
  getBlogLatestArticleDate,
} from "@/server/content-gen/blog/category-loader";
import { Feuille2027, dateLongue } from "../../_v2027/commun";
import { collectionBlog2027 } from "../../_v2027/jsonld-2027";
import { FilB, Ico, NuitB, QuestionsB, SpriteBlog, TitreB, sceneDe } from "../../_v2027/nv";
import {
  APPUI_RUBRIQUES,
  BREF_RUBRIQUES_2027,
  CHEMIN_RUBRIQUES,
  FAQ_RUBRIQUES,
  H1_RUBRIQUES,
  QUESTIONS_RUBRIQUES,
} from "./contenu-2027";

const ICONE: Readonly<Record<string, string>> = {
  "blog-audits-ia": "i-audit",
  "blog-formations-ia": "i-form",
  "blog-implementations-ia": "i-cog",
  "blog-coaching-1-to-1": "i-talk",
  "blog-sites-web-augmentes": "i-web",
};

function Scene({ slug, priorite = false }: { slug: string; priorite?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- illustration SVG statique, dimensions fixes (CLS = 0)
    <img
      src={`/refonte/pages/blog/scene-${sceneDe(null, slug)}.svg`}
      width={1200}
      height={675}
      alt=""
      decoding="async"
      {...(priorite ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
    />
  );
}

export async function CorpsCategories2027() {
  const [comptes, derniere] = await Promise.all([
    getBlogCategoryCounts(),
    getBlogLatestArticleDate(),
  ]);
  const maj = derniere ? derniere.slice(0, 10) : null;
  const rubriques = RUBRIQUES_BLOG_2027;
  return (
    <CadrePage2027 cle="blog-rubrique">
      <Feuille2027 />
      <FeuillePage2027 cle="blog-rubriques" />
      <SpriteBlog />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin: CHEMIN_RUBRIQUES,
            nom: "Les rubriques du blog de l’IA en entreprise",
            bref: BREF_RUBRIQUES_2027,
            majLe: maj,
          }),
          {
            "@type": "ItemList",
            "@id": `${SITE_URL}/fr${CHEMIN_RUBRIQUES}#itemlist`,
            name: "Rubriques du blog Axion-IA.com",
            inLanguage: "fr",
            numberOfItems: rubriques.length,
            itemListElement: rubriques.map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${SITE_URL}/fr/blog/categorie/${r.slug}`,
              name: r.libelle,
            })),
          },
          buildFaqJsonLd({
            items: FAQ_RUBRIQUES.map((x) => ({ question: x.q, answer: x.r })),
          }),
        ]}
      />
      <div className="bgp blog-pg br">
        <section className="band b-hero br-hero" aria-labelledby="hero-heading">
          <div className="in">
            <div className="br-tete">
              <FilB
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "Blog", href: "/blog" },
                  { nom: "Rubriques", href: CHEMIN_RUBRIQUES },
                ]}
              />
              <h1 className="b-h1" id="hero-heading">
                {H1_RUBRIQUES.avant}
                <em className="b-sou">{H1_RUBRIQUES.accent}</em>
              </h1>
              <p className="br-appui">{APPUI_RUBRIQUES}</p>
            </div>
            {/* L'éventail : décor du premier écran (les mêmes liens sont dans la grille, juste en dessous). */}
            <ul className="br-eventail" aria-hidden="true">
              {rubriques.map((r, i) => (
                <li key={r.slug} className={`tt-${r.teinte}`}>
                  <Link href={`/fr/blog/categorie/${r.slug}`} prefetch={false} tabIndex={-1}>
                    <Scene slug={r.slug} priorite={i === 2} />
                    <span>
                      <Ico id={ICONE[r.slug] ?? "i-cog"} />
                      {r.libelle}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="br-actions">
              <a className="btn-p" href="#rubriques">
                Choisir une rubrique <Ico id="i-arrow" />
              </a>
              <Link className="lien-fl" href="/fr/blog" prefetch={false}>
                Tous les articles
              </Link>
            </div>
          </div>
        </section>

        <section className="band sable br-liste" id="rubriques" aria-labelledby="t-rub">
          <div className="in">
            <div className="br-entete">
              <TitreB avant="Cinq questions, cinq " accent="rubriques" id="t-rub" />
              <p className="br-bref" id="axion-direct-answer" data-en-bref>
                {BREF_RUBRIQUES_2027}
              </p>
            </div>
            <ol className="br-grille">
              {rubriques.map((r, i) => {
                const n = comptes[r.slug] ?? 0;
                const q = QUESTIONS_RUBRIQUES[r.slug];
                return (
                  <li key={r.slug} className={`tt-${r.teinte}`}>
                    <Link
                      className="br-tuile"
                      href={`/fr/blog/categorie/${r.slug}`}
                      prefetch={false}
                    >
                      <span className="br-img">
                        <Scene slug={r.slug} />
                      </span>
                      <span className="br-tx">
                        <span className="br-num" aria-hidden="true">
                          {i + 1}
                        </span>
                        <span className="br-q">{q?.question ?? r.libelle}</span>
                        <span className="br-gain">{q?.gain ?? r.appui}</span>
                        <span className="br-pied">
                          <b>{r.libelle}</b>
                          <span className="br-go">
                            {n > 0 ? `${n} article${n > 1 ? "s" : ""}` : "Voir les articles"}{" "}
                            <Ico id="i-arrow" />
                          </span>
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
            {maj ? (
              <p className="b-majv">
                Mis à jour le <time dateTime={maj}>{dateLongue(maj)}</time>
              </p>
            ) : null}
          </div>
        </section>

        <section className="band br-faq" id="faq" aria-labelledby="t-faq">
          <div className="in">
            <TitreB avant="Avant de " accent="choisir" id="t-faq" />
            <QuestionsB items={FAQ_RUBRIQUES} />
          </div>
        </section>

        <NuitB
          depuis="blog-rubrique"
          titre={
            <>
              Votre question n’est pas dans la liste ? <em className="acc">Parlons-en.</em>
            </>
          }
        />
      </div>
    </CadrePage2027>
  );
}
