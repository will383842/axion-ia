import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { getBlogCategoryLabel, getBlogPostsByCategory } from "@/content/transversal";
import { RUBRIQUES_BLOG_2027, rubrique2027 } from "@/content/contenu-2027/blog";
import { getDbArticlesByCategorySlug } from "@/server/content-gen/blog/category-loader";
import { blogCategoryLabel } from "@/server/content-gen/lib/category-mapper";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import {
  AppelFinal2027,
  Feuille2027,
  Fleche,
  GrilleArticles,
  Pastilles,
  dateCourte,
  dateLaPlusRecente,
  dateLongue,
  hrefArticle,
  jourIso,
  pastillesRubriques,
  photoDeCarte,
  type CarteArticle2027,
  EtatVide,
} from "./commun";
import { illustrerCartes } from "./images-des-cartes";
import { facettesLiables } from "./Corps";
import { faqRetrouveeRubrique } from "./faq-retrouvee-rubriques";
import { FiltreRubrique } from "./FiltreRubrique";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";
import { ETIQUETTES_REPERES, TITRE_FINAL_BLOG, herosRubrique } from "./rubrique-heros";
import { VisuelRubrique } from "./rubrique-visuels";

/** Feuille propre aux rubriques : `public/refonte/pages/blog-rubrique.css` (en plus de la feuille de la famille). */
export const FEUILLE_RUBRIQUE = "blog-rubrique";

/** Article le plus récent d'une liste (mise à jour, sinon publication) : c'est lui que le bouton du héros ouvre. */
export function dernierArticle(
  articles: ReadonlyArray<CarteArticle2027>,
): CarteArticle2027 | undefined {
  let choisi: CarteArticle2027 | undefined;
  let max = "";
  for (const a of articles) {
    const j = jourIso(a.majLe ?? a.publieLe) ?? "";
    if (!choisi || j > max) {
      choisi = a;
      max = j;
    }
  }
  return choisi;
}

/**
 * Articles d'une rubrique, sans illustration : mêmes sources que l'ancienne page (base d'abord,
 * puis fichiers). Ne lit aucun texte d'article (assez pour `generateMetadata`).
 */
export async function listeDeRubrique(slug: string): Promise<CarteArticle2027[]> {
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

/** Les mêmes, illustrés pour l'affichage. */
export async function articlesDeRubrique(slug: string): Promise<CarteArticle2027[]> {
  return illustrerCartes(await listeDeRubrique(slug));
}

export function libelleDeLaRubrique(slug: string): string | null {
  return rubrique2027(slug)?.libelle ?? getBlogCategoryLabel(slug) ?? blogCategoryLabel(slug, "fr");
}

/**
 * Rubrique du blog v2027 : corps serveur, aucun JavaScript client.
 *
 * Premier écran (brief du 22/12/2026) : fond ivoire à halo pêche, deux zones, un titre de gain, une ligne d'appui,
 * un bouton brique, un dessin d'entreprise propre à la rubrique. « En bref » (citation pour les moteurs et les IA)
 * est gardé mot pour mot, juste sous le premier écran. `articles` : liste déjà chargée (tests, aperçus).
 */
export async function CorpsRubrique2027({
  slug,
  articles: fournis,
}: {
  slug: string;
  articles?: ReadonlyArray<CarteArticle2027>;
}) {
  const r = rubrique2027(slug);
  const h = herosRubrique(slug);
  const libelle = libelleDeLaRubrique(slug) ?? "Rubrique";
  const articles = fournis ?? (await articlesDeRubrique(slug));
  const maj = dateLaPlusRecente(articles);
  const une = dernierArticle(articles);
  const bref =
    r?.bref ??
    `Les articles de la rubrique ${libelle} du blog d’Axion-IA.com réunissent des méthodes et des cas d’usage concrets pour décider quoi faire de l’IA dans votre entreprise.`;
  const chemin = `/blog/categorie/${slug}`;
  const facettes = facettesLiables();
  const aDesFacettes = facettes.secteurs.length + facettes.besoins.length > 0;
  const nb = articles.length;
  const faqEnPlus = faqRetrouveeRubrique(slug);

  return (
    <CadrePage2027 cle="blog-rubrique">
      <Feuille2027 />
      <FeuillePage2027 cle={FEUILLE_RUBRIQUE} />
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

      <section aria-labelledby="hero-heading" className={`p27-sec br-hero br-hero--${slug}`}>
        <div className="p27-in br-hero-g">
          <div className="br-hero-t">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Blog", href: "/blog" },
                { nom: "Rubriques", href: "/blog/categorie" },
                { nom: libelle, href: chemin },
              ]}
            />
            <Titre
              niveau={1}
              texte={h ? h.h1 : (r?.h1 ?? `${libelle} : les articles`)}
              id="hero-heading"
            />
            <p className="br-appui">{h?.appui ?? r?.appui ?? "Les articles de la rubrique."}</p>
            <div className="br-act">
              {une ? (
                <Link className="p27-btn" href={hrefArticle(une)} prefetch={false}>
                  Lire le dernier article
                </Link>
              ) : (
                <BoutonAppel depuis="blog-rubrique" />
              )}
              {r ? (
                <Link className="br-lien2" href={`/fr${r.prestation.href}`} prefetch={false}>
                  {h?.offre.lien ?? r.prestation.libelle}
                </Link>
              ) : null}
            </div>
          </div>
          <div className="br-hero-v">
            <VisuelRubrique slug={slug} />
            {nb > 0 ? (
              <p className="br-compte">
                <b>{nb}</b> article{nb > 1 ? "s" : ""}
              </p>
            ) : null}
            {une ? (
              <p className="br-une">
                <span>À la une</span>
                <b>{une.titre}</b>
                {jourIso(une.publieLe) ? (
                  <time dateTime={jourIso(une.publieLe) ?? undefined}>
                    {dateCourte(une.publieLe)}
                  </time>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section aria-label="En bref" className="p27-sec br-bref">
        <div className="p27-in br-bref-g">
          <div className="br-bref-c">
            <b>En bref</b>
            <p id="axion-direct-answer" data-en-bref>
              {bref}
            </p>
            {maj ? (
              <p className="br-maj">
                Mis à jour le <time dateTime={maj}>{dateLongue(maj)}</time>
              </p>
            ) : null}
          </div>
          {h ? (
            <ol className="br-rep">
              {h.reperes.map((x, i) => (
                <li key={x.titre} className={`br-rep-${i + 1}`}>
                  <span className="br-rep-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="br-rep-e">{ETIQUETTES_REPERES[i]}</span>
                  <b>{x.titre}</b>
                  <span className="br-rep-x">{x.texte}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </section>

      <div className="br-art">
        <Section fond="sable" id="articles" etiquette="t-art">
          <Titre
            niveau={2}
            texte={{ avant: "Tous les articles ", accent: "de la rubrique" }}
            id="t-art"
          />
          {articles.length > 1 ? <FiltreRubrique /> : null}
          {articles.length > 0 ? (
            <GrilleArticles articles={articles} id="grille-rubrique" />
          ) : (
            <EtatVide
              titre="Cette rubrique se remplit"
              texte="Les premiers articles de cette rubrique arrivent bientôt. Le reste du blog est déjà en ligne."
            />
          )}
        </Section>
      </div>

      {r && h ? (
        <section aria-labelledby="t-offre" id="offre" className="p27-sec p27-sec--peche br-offre">
          <div className="p27-in br-offre-g">
            <div className="br-offre-q">
              <span className="br-offre-e">Votre question</span>
              <h2 className="p27-h p27-h--2 p27-h--large" id="t-offre">
                {h.offre.question}
              </h2>
            </div>
            <div className="br-offre-c">
              <p className="br-offre-r">{h.offre.reponse}</p>
              <p className="br-offre-t">{h.offre.transformation}</p>
              <Link className="p27-btn" href={`/fr${r.prestation.href}`} prefetch={false}>
                {h.offre.lien}
              </Link>
            </div>
          </div>
        </section>
      ) : null}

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
          <p className="bl-plus">
            <Link className="bl-lien" href="/fr/blog" prefetch={false}>
              <Fleche /> Tous les articles du blog
            </Link>
          </p>
        </Section>
      )}

      {r ? (
        <Section id="faq" etiquette="t-faq">
          <Titre
            niveau={2}
            texte={r.faqTitre ?? { avant: "Questions sur ", accent: "cette rubrique" }}
            id="t-faq"
          />
          <Faq id="faq-rubrique" questions={r.faq} enPlus={faqEnPlus} />
        </Section>
      ) : null}

      <AppelFinal2027 depuis="blog-rubrique" titre={TITRE_FINAL_BLOG} />
      {r ? <FaqRetrouvee sujet={`la rubrique ${libelle}`} questions={faqEnPlus} /> : null}
    </CadrePage2027>
  );
}
