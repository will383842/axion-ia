import { champsImageJsonLd } from "@/lib/images/image-json-ld";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { envelopperTableaux, franciserAlts } from "@/server/content-gen/blog/transformations";
import { altFrOuNull } from "@/lib/image-alt-fr";
import Link from "next/link";
import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import { FeuillePartenaires, FinParrainage } from "@/components/partenaires/EncartsParrainage";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import { placerEncartsActualite } from "@/lib/partenaires/placement";
import { Fragment } from "react";
import type { Prisma } from "../../../../../../prisma/generated/client";
import { PartageArticle } from "@/components/pages-2027/socle/PartageArticle";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { estUrlPhotoUnsplash, photoAffichable } from "@/lib/images/photo-unsplash";
import { prisma } from "@/lib/prisma";
import { buildWebPageJsonLd, ensureArticleMetaDescription, SITE_URL } from "@/lib/seo";
import { buildNewsArticleJsonLd } from "@/lib/seo-content-gen-factories";
import {
  altIllustrationParCategorie,
  imagesJsonLdIllustration,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import { auteurArticleJsonLd } from "@/lib/blog/auteur-article";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { buildToc } from "@/lib/knowledge/article-enrich";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { parseFaqItems } from "@/server/content-gen/shared/faq-items";
import {
  compterMotsTexte,
  texteDuCorps,
  unSeulBlocSources,
} from "@/server/content-gen/shared/sources-et-chapo";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { loadAdjacentArticlesByType } from "@/server/content-gen/blog/loader";
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import { itemsPourJsonLd } from "@/components/content-gen/ArticleFaq";
import { aDesSourcesAffichables, sourceAffichable } from "@/components/content-gen/ArticleSources";
import {
  AppelFinal2027,
  Feuille2027,
  Visuel,
  dateCourte,
  dateLongue,
  libelleSource,
  typoFr,
} from "../../_v2027/commun";
import { MENTION_IA_2027 } from "../../_v2027/contenu-2027";
import { CarteAction2027, EncartMilieu2027 } from "../../_v2027/action";
import {
  extraireEnBref,
  marquerSectionsCles,
  placesAction,
  segmenter,
  titresDejaNumerotes,
} from "../../_v2027/corps-habille";

/** La brève chargée par `page.tsx` (traduction française + article, auteur et rubrique). */
export type TraductionActualite = Prisma.ArticleTranslationGetPayload<{
  include: { article: { include: { author: true; category: true } } };
}>;

/** Description unique de la page (même calcul que l'ancienne : plancher des articles, titre en dernier recours). */
function description(t: {
  metaDescription: string | null;
  excerpt: string | null;
  title: string;
}): string {
  const brute = t.metaDescription?.trim() || t.excerpt?.trim() || "";
  return ensureArticleMetaDescription(brute, { excerpt: t.excerpt }) || t.title;
}

/** Chapô : l'extrait, sinon les deux premières phrases du texte. */
function chapo(excerpt: string | null | undefined, corps: string): string | null {
  const brut = (excerpt ?? "").trim();
  if (brut.length > 0) return brut;
  const phrases = texteDuCorps(corps)
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-ZÀÉÈÔÎÊ])/)
    .filter((s) => s.length > 0)
    .slice(0, 2)
    .join(" ");
  return phrases.length > 0 ? phrases : null;
}

async function citationsDe(articleId: string) {
  const rows = await prisma.contentCitation.findMany({
    where: { articleId, externalReference: { isAlive: true } },
    include: { externalReference: true },
  });
  return rows.map((c) => ({
    url: c.externalReference.url,
    title: c.externalReference.title,
    ...(c.externalReference.publisher ? { publisher: c.externalReference.publisher } : {}),
    ...(c.externalReference.publishedAt
      ? { publishedAt: c.externalReference.publishedAt.toISOString() }
      : {}),
  }));
}

/**
 * Brève v2027 : corps serveur. Mêmes données, mêmes fabriques de JSON-LD, même assainissement du corps HTML que
 * l'ancienne page ; seuls l'habillage et l'ordre des blocs changent (maquette `maquette-actualite-breve.html`).
 *
 * `apercu` (console, aperçu de relecture) : même rendu, sans JSON-LD, sans lien markdown ni articles voisins.
 */
export async function CorpsActualite2027({
  t,
  slug,
  apercu = false,
  maintenant = new Date(),
}: {
  t: TraductionActualite;
  slug: string;
  apercu?: boolean;
  /** Date de référence des primes partenaires (essais). */
  maintenant?: Date;
}) {
  const article = t.article;
  const sourceUrl = article.newsSourceUrl;
  const sourceName = article.newsSourceName;
  const citations = await citationsDe(article.id);
  const mots = compterMotsTexte(t.bodyText ?? t.body);
  // Photo Unsplash sans crédit complet : pas affichée, donc pas déclarée (illustration à la place).
  const imageDeclaree = t.ogImage ?? article.featuredImage;
  const imageUrl =
    imageDeclaree &&
    (!estUrlPhotoUnsplash(imageDeclaree) ||
      photoAffichable(imageDeclaree, {
        nom: article.featuredImagePhotographerName,
        url: article.featuredImagePhotographerUrl,
      }))
      ? imageDeclaree
      : undefined;
  // F131 — alt et crédit photo du JSON-LD = ceux de la page (même calcul que le blog). Seulement
  // quand l'image déclarée EST la photo de couverture ; une image de partage distincte reste telle
  // quelle (pas de crédit d'une autre photo). Le nom de la source média reste dans `sourceName`.
  const imageNews =
    imageUrl && imageUrl === article.featuredImage
      ? champsImageJsonLd({
          src: article.featuredImage,
          alt: article.featuredImageAltFr,
          titre: t.title,
          locale: "fr",
          photographerName: article.featuredImagePhotographerName,
          photographerUrl: article.featuredImagePhotographerUrl,
          siteUrl: SITE_URL,
        })
      : null;
  const rubrique = article.newsCategory ?? article.category?.id ?? undefined;
  const updatedIso = t.updatedAt ? t.updatedAt.toISOString().slice(0, 10) : null;
  const montreMaj =
    t.updatedAt != null &&
    article.publishedAt != null &&
    t.updatedAt.getTime() !== article.publishedAt.getTime();
  const pointCle = article.keyTakeaway ?? null;
  const byline = bylineAuteurArticle("fr");
  const citationExpert =
    article.expertQuoteName && article.expertQuoteText
      ? {
          name: article.expertQuoteName,
          title: article.expertQuoteTitle ?? null,
          text: article.expertQuoteText,
        }
      : null;

  // Corps : HTML content-gen assaini (ancres de sommaire), sinon texte plat en paragraphes.
  const aHtml =
    typeof t.body === "string" && /<(h[1-6]|p|ul|ol|blockquote|table|figure|div)\b/i.test(t.body);
  const sommaire = aHtml
    ? buildToc(
        unSeulBlocSources(
          franciserAlts(sansDocumentsInternes(sanitizeContentGenHtml(t.body)), t.title),
          aDesSourcesAffichables(citations.map((c) => ({ name: c.title, url: c.url }))),
        ),
      )
    : null;
  const corpsPrefixe = sommaire ? prefixerLiensInternes(sommaire.html, "fr") : null;
  const paragraphes = (t.bodyText ?? "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const { restantes, jsonLd: faqCorps } = faqPageUnique(
    parseFaqItems(article.faqJson),
    corpsPrefixe,
    updatedIso,
  );
  const questions = itemsPourJsonLd(restantes).map((i) => ({ q: i.question, r: i.answer }));
  // Habillage APRÈS la FAQ et le JSON-LD : « En bref » monte dans la carte « L'essentiel ».
  const enBref = corpsPrefixe === null ? null : extraireEnBref(corpsPrefixe);
  // Tableaux larges : région défilante atteignable au clavier, comme sur le blog.
  const html = enBref ? envelopperTableaux(enBref.html, "Tableau") : null;
  const segments = html === null ? [] : segmenter(html);
  const [milieu] = placesAction(segments);
  // Encarts partenaires : APRÈS le JSON-LD, la FAQ, le sommaire et le décompte des mots ; jamais en colonne.
  const encarts = parrainageActif();
  const systeme = placerEncartsActualite(segments, milieu === undefined ? [] : [milieu]);

  const newsJsonLd = buildNewsArticleJsonLd({
    title: t.title,
    description: description(t),
    slug,
    locale: "fr",
    publishedAt: article.publishedAt ?? article.createdAt,
    updatedAt: t.updatedAt,
    wordCount: mots,
    urlSegment: "actualites",
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(sourceName ? { sourceName } : {}),
    ...(imageNews
      ? imageNews
      : imageUrl
        ? {
            imageUrl: imageUrl.startsWith("http")
              ? imageUrl
              : `${SITE_URL}${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`,
          }
        : { imagesJsonLd: imagesJsonLdIllustration(article.category?.slug, SITE_URL) }),
    auteur: auteurArticleJsonLd(),
    ...(rubrique ? { section: rubrique } : {}),
    ...(article.publishedAtDateline ? { dateline: article.publishedAtDateline } : {}),
    ...(citations.length > 0 ? { citations } : {}),
  });

  // La page elle-même (l'article la cite par `mainEntityOfPage`) : date, passages à lire, article porté.
  const pageJsonLd = buildWebPageJsonLd({
    locale: "fr",
    path: `/actualites/${slug}`,
    id: `${SITE_URL}/fr/actualites/${slug}`,
    name: t.title,
    description: description(t),
    dateModified: (t.updatedAt ?? article.publishedAt ?? article.createdAt).toISOString(),
    mainEntity: { "@id": `${SITE_URL}/fr/actualites/${slug}#article` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });

  const [liees, adjacentes] = apercu
    ? [[], { prev: null, next: null }]
    : await Promise.all([
        findRelatedArticles({ currentSlug: slug, currentTitle: t.title, locale: "fr", limit: 3 }),
        loadAdjacentArticlesByType(slug, "fr", "news"),
      ]);

  // F122 : une photo Unsplash sans crédit complet n'est pas montrée (illustration de rubrique).
  const photoOk =
    !!article.featuredImage &&
    (!estUrlPhotoUnsplash(article.featuredImage) ||
      photoAffichable(article.featuredImage, {
        nom: article.featuredImagePhotographerName,
        url: article.featuredImagePhotographerUrl,
      }));
  const photo = photoOk
    ? (article.featuredImage as string)
    : urlIllustrationArticle(article.category?.slug);
  const altPhoto = photoOk
    ? (altFrOuNull(article.featuredImageAltFr, t.title) ?? t.title)
    : altIllustrationParCategorie(article.category?.slug);
  const lead = chapo(t.excerpt, t.bodyText ?? t.body);
  const sources = citations.filter((c) => sourceAffichable({ name: c.title, url: c.url }));
  const titreEntier = t.title;
  const coupe = titreEntier.indexOf(" : ");
  const titre =
    coupe > 0
      ? {
          avant: `${typoFr(titreEntier.slice(0, coupe))}\u00a0: `,
          accent: typoFr(titreEntier.slice(coupe + 3)),
        }
      : typoFr(titreEntier);
  const toc = (sommaire?.toc ?? []).filter((h) => html?.includes(`id="${h.id}"`));

  const finPartenaires = encarts ? (
    <FinParrainage maintenant={maintenant} cible feuille={false} />
  ) : null;

  return (
    <CadrePage2027 cle="actualite">
      <Feuille2027 />
      <FeuillePage2027 cle="actualites-corps" />
      {!apercu && paliersIndexable(article.indexationTier) ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={`/api/markdown/actualites/${slug}`}
          title={`${t.title} (markdown)`}
        />
      ) : null}
      {apercu ? null : (
        <JsonLd
          graphe={[
            pageJsonLd,
            newsJsonLd,
            faqCorps,
            liees.length > 0
              ? {
                  "@context": "https://schema.org",
                  "@type": "ItemList",
                  name: "À lire aussi",
                  itemListElement: liees.map((r, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    url: `${SITE_URL}/fr/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
                    name: r.title,
                  })),
                }
              : null,
          ]}
        />
      )}
      <article>
        <header className="p27-sec p27-sec--peche ac-top" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane
              sansJsonLd={apercu}
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Actualités", href: "/actualites" },
                { nom: t.title, href: `/actualites/${slug}` },
              ]}
            />
            <Link className="ac-retour" href="/fr/actualites" prefetch={false}>
              ‹ Actualités
            </Link>
            {article.newsCategory ? <p className="ac-type">{article.newsCategory}</p> : null}
            <Titre niveau={1} texte={titre} id="hero-heading" large />
            {lead ? (
              <p className="ac-chapo-h" data-en-bref>
                {lead}
              </p>
            ) : null}
            <p className="ac-by">
              <span>
                Par{" "}
                <Link href={`/fr${byline.href}`} prefetch={false}>
                  {byline.nom}
                </Link>
              </span>
              {article.publishedAt ? (
                <span>
                  Publié le{" "}
                  <time dateTime={article.publishedAt.toISOString()}>
                    {dateLongue(article.publishedAt)}
                  </time>
                </span>
              ) : null}
              {montreMaj && t.updatedAt ? (
                <span>
                  Mis à jour le{" "}
                  <time dateTime={t.updatedAt.toISOString()}>{dateLongue(t.updatedAt)}</time>
                </span>
              ) : null}
              {mots > 0 ? <span>{Math.max(1, Math.round(mots / 220))} min de lecture</span> : null}
            </p>
            <figure className="ac-fig">
              <Visuel
                src={photo}
                alt={altPhoto}
                prioritaire
                tailles="(min-width: 1024px) 900px, 100vw"
              />
              {photoOk && article.featuredImagePhotographerName ? (
                <figcaption>
                  {estUrlPhotoUnsplash(article.featuredImage) ? (
                    // Condition Unsplash : « Photo : Nom sur Unsplash », deux liens.
                    <UnsplashCredit
                      photographerName={article.featuredImagePhotographerName}
                      photographerUrl={article.featuredImagePhotographerUrl}
                    />
                  ) : (
                    <>
                      Photo :{" "}
                      {article.featuredImagePhotographerUrl ? (
                        <a
                          href={article.featuredImagePhotographerUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {article.featuredImagePhotographerName}
                        </a>
                      ) : (
                        article.featuredImagePhotographerName
                      )}
                    </>
                  )}
                </figcaption>
              ) : null}
            </figure>
          </div>
        </header>

        <div className="p27-sec">
          <div className="p27-in">
            <div className="ac-corps ac-corps--lat">
              <div>
                {pointCle || enBref?.bloc ? (
                  <section className="ac-ess ac-coches" aria-labelledby="t-ess">
                    <h2 id="t-ess">L’essentiel</h2>
                    {pointCle ? <p>{pointCle}</p> : null}
                    {enBref?.bloc ? (
                      <div dangerouslySetInnerHTML={{ __html: enBref.bloc }} />
                    ) : null}
                  </section>
                ) : null}
                {toc.length >= 2 ? (
                  <details className="ac-som ac-som-tel">
                    <summary>Dans cette brève</summary>
                    <ol>
                      {toc.map((h) => (
                        <li key={h.id}>
                          <a href={`#${h.id}`}>{h.text}</a>
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : null}
                {encarts ? <FeuillePartenaires /> : null}
                <div
                  className={
                    titresDejaNumerotes(segments) ? "ac-texte ac-texte--sans-num" : "ac-texte"
                  }
                >
                  {html === null ? (
                    <div className="ac-art">
                      {paragraphes.map((p, i) => (
                        <p key={`p-${i}`}>{p}</p>
                      ))}
                    </div>
                  ) : (
                    segments.map((s, i) => (
                      <Fragment key={i}>
                        {s.html.trim() ? (
                          <div
                            className="ac-art"
                            dangerouslySetInnerHTML={{ __html: marquerSectionsCles(s.html) }}
                          />
                        ) : null}
                        {i === milieu ? <EncartMilieu2027 depuis="actualite-milieu" /> : null}
                        {encarts && i === systeme ? (
                          <EncartSystemeIo maintenant={maintenant} feuille={false} />
                        ) : null}
                      </Fragment>
                    ))
                  )}
                </div>
                {sourceName ? (
                  <div className="ac-boite ac-origine">
                    <b>Source</b>
                    <p>{sourceName}</p>
                    {sourceUrl ? (
                      <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                        Lire la source d’origine
                      </a>
                    ) : null}
                  </div>
                ) : null}
                {citationExpert ? (
                  <figure className="ac-ess">
                    <blockquote data-aeo="expert-quote">{citationExpert.text}</blockquote>
                    <figcaption>
                      {citationExpert.name}
                      {citationExpert.title ? `, ${citationExpert.title}` : ""}
                    </figcaption>
                  </figure>
                ) : null}
                {finPartenaires}
                <p className="ac-ia">
                  <strong>Rédaction.</strong> {MENTION_IA_2027}{" "}
                  <Link href="/fr/transparence" prefetch={false}>
                    Notre transparence sur l’IA
                  </Link>
                  .
                </p>
                <PartageArticle
                  url={`${SITE_URL}/fr/actualites/${slug}`}
                  titre={t.title}
                  auteurNom={byline.nom}
                  auteurLinkedin={byline.linkedinUrl}
                />
              </div>
              <aside className="ac-aside" aria-label="Sommaire et sources">
                <CarteAction2027 depuis="actualite-colonne" />
                {toc.length >= 2 ? (
                  <nav className="ac-som" aria-labelledby="t-som">
                    <b id="t-som">Dans cette brève</b>
                    <ol>
                      {toc.map((h) => (
                        <li key={h.id}>
                          <a href={`#${h.id}`}>{h.text}</a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                ) : null}
                {sources.length > 0 ? (
                  <div className="ac-boite">
                    <b>Sources citées</b>
                    <ul>
                      {sources.map((c) => (
                        <li key={c.url}>
                          <a href={c.url} target="_blank" rel="nofollow noopener noreferrer">
                            {libelleSource(c)}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </aside>
            </div>
          </div>
        </div>
      </article>

      {questions.length > 0 ? (
        <Section id="faq" etiquette="t-faq">
          <Titre niveau={2} texte={{ avant: "Vos ", accent: "questions" }} id="t-faq" />
          <Faq id="faq-breve" questions={questions} jsonLd={!apercu && faqCorps === null} />
        </Section>
      ) : null}

      {liees.length > 0 || adjacentes.prev || adjacentes.next ? (
        <Section fond="sable" id="lire-aussi" etiquette="t-lire-aussi">
          <Titre niveau={2} texte={{ avant: "À lire ", accent: "aussi" }} id="t-lire-aussi" />
          {liees.length > 0 ? (
            <ul className="ac-grille ac-grille--3">
              {liees.map((r) => {
                const href = `/fr/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`;
                return (
                  <li key={r.slug}>
                    <article className="ac-carte">
                      <Link href={href} prefetch={false} tabIndex={-1} aria-hidden="true">
                        <Visuel
                          src={r.imageUrl ?? urlIllustrationArticle(null)}
                          alt=""
                          tailles="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw"
                        />
                      </Link>
                      <div className="ac-txt">
                        <h3 className="ac-t">
                          <Link href={href} prefetch={false}>
                            {typoFr(r.title)}
                          </Link>
                        </h3>
                        {r.excerpt ? <p className="ac-chapo">{typoFr(r.excerpt)}</p> : null}
                        {r.publishedAt ? (
                          <p className="ac-src">
                            {/^\d{4}-\d{2}-\d{2}/.test(r.publishedAt)
                              ? dateCourte(r.publishedAt)
                              : r.publishedAt}
                          </p>
                        ) : null}
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="ac-plus">
            {adjacentes.prev ? (
              <Link className="ac-lien" href={adjacentes.prev.href} prefetch={false}>
                ‹ {typoFr(adjacentes.prev.title)}
              </Link>
            ) : null}
            {adjacentes.next ? (
              <Link className="ac-lien" href={adjacentes.next.href} prefetch={false}>
                {typoFr(adjacentes.next.title)} ›
              </Link>
            ) : null}
            <Link className="ac-lien" href="/fr/actualites" prefetch={false}>
              Toutes les actualités
            </Link>
          </p>
        </Section>
      ) : null}

      {encarts && systeme === null && (liees.length > 0 || adjacentes.prev || adjacentes.next) ? (
        <div className="p27-sec">
          <div className="p27-in">
            <EncartSystemeIo maintenant={maintenant} feuille={false} />
          </div>
        </div>
      ) : null}

      <AppelFinal2027
        titre={{ avant: "Un sujet à regarder ", accent: "dans votre entreprise", apres: "\u00a0?" }}
        depuis="actualite"
      />
    </CadrePage2027>
  );
}
