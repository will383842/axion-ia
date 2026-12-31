import Link from "next/link";
import { Fragment } from "react";
import { CarteAction2027, EncartMilieu2027 } from "@/app/[locale]/actualites/_v2027/action";
import {
  bandeauxEtape,
  placesAction,
  segmenter,
  titresDejaNumerotes,
} from "@/app/[locale]/actualites/_v2027/corps-habille";
import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import {
  EncartParrainage,
  FeuillePartenaires,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import {
  ECART_MIN_SYSTEME_PX,
  hauteurEstimee,
  placerDansSegments,
} from "@/lib/partenaires/placement";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { champsImageJsonLd } from "@/lib/images/image-json-ld";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { envelopperTableaux, franciserAlts } from "@/server/content-gen/blog/transformations";
import {
  Visuel,
  dateCourte,
  dateLongue,
  libelleSource,
  typoFr,
} from "@/app/[locale]/actualites/_v2027/commun";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { PartageArticle } from "@/components/pages-2027/socle/PartageArticle";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { Feuilles2027, FinNuit2027 } from "@/components/pages-2027/ressources/commun";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { estUrlPhotoUnsplash, photoAffichable } from "@/lib/images/photo-unsplash";
import { SITE_URL } from "@/lib/seo";
import { buildArticleJsonLd, buildHowToJsonLd } from "@/lib/seo-content-gen-factories";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import { auteurArticleJsonLd } from "@/lib/blog/auteur-article";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { buildToc } from "@/lib/knowledge/article-enrich";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { unSeulBlocSources } from "@/server/content-gen/shared/sources-et-chapo";
import { loadAdjacentArticlesByType, loadPeopleAlsoAsk } from "@/server/content-gen/blog/loader";
import { termesPourTexte } from "@/content/maillage-glossaire";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { LiensCommerciaux } from "@/components/sections/LiensCommerciaux";
import { ArticleNewsletterInline } from "@/components/content-gen/ArticleNewsletterInline";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import { itemsPourJsonLd } from "@/components/content-gen/ArticleFaq";
import { aDesSourcesAffichables, sourceAffichable } from "@/components/content-gen/ArticleSources";
import type { GuideArticleView } from "@/server/content-gen/guides/loader";

/** Rédaction assistée par une IA : mention gardée sur chaque guide (registre : transparence). */
const MENTION_GUIDE_2027 =
  "Guide rédigé avec l’aide d’une IA générative, puis contrôlé avant publication.";

const SUITE_GUIDE = [
  { nom: "La cartographie de l’entreprise", href: "/fr/cartographie" },
  { nom: "Les outils IA", href: "/fr/stack-ia" },
  { nom: "La Journée IA", href: "/fr/journee-ia" },
] as const;

/**
 * Guide pilier v2027 : corps serveur. Mêmes données, mêmes fabriques de JSON-LD (HowTo si étapes fiables, sinon
 * Article), même assainissement du corps HTML que l'ancienne page ; seuls l'habillage et l'ordre des blocs
 * changent (maquette `maquette-guide.html`).
 *
 * `apercu` (console, aperçu de relecture) : même rendu, sans JSON-LD, lien markdown, articles voisins,
 * infographies ni inscription à la lettre. `sansDates` : guide pas encore publié, aucune date affichée.
 */
export async function CorpsGuide2027({
  guide,
  slug,
  apercu = false,
  sansDates = false,
  maintenant = new Date(),
}: {
  guide: GuideArticleView;
  slug: string;
  apercu?: boolean;
  sansDates?: boolean;
  /** Date de référence des primes partenaires (essais). */
  maintenant?: Date;
}) {
  const imageGuide = champsImageJsonLd({
    src: guide.featuredImage,
    alt: guide.featuredImageAlt,
    titre: guide.title,
    locale: "fr",
    photographerName: guide.photographerName,
    photographerUrl: guide.photographerUrl,
    siteUrl: SITE_URL,
  });
  const jsonLd = guide.hasStructuredSteps
    ? buildHowToJsonLd({
        name: guide.title,
        description: guide.excerpt || guide.title,
        slug,
        locale: "fr",
        publishedAt: guide.publishedAt,
        updatedAt: guide.updatedAt,
        steps: guide.steps.map((s) => ({ name: s.name, text: s.text })),
        auteur: auteurArticleJsonLd(),
        ...(imageGuide ?? {}),
      })
    : buildArticleJsonLd({
        title: guide.title,
        description: guide.excerpt,
        slug,
        locale: "fr",
        publishedAt: guide.publishedAt,
        updatedAt: guide.updatedAt,
        urlSegment: "guides",
        auteur: auteurArticleJsonLd(),
        ...(imageGuide ?? {}),
      });
  const byline = bylineAuteurArticle("fr");
  const updatedIso = guide.updatedAt.toISOString().slice(0, 10);
  const montreMaj = updatedIso > guide.publishedAt.toISOString().slice(0, 10);

  // Corps : HTML content-gen assaini (ancres de sommaire) quand il en est, sinon paragraphes de texte.
  const aHtml =
    /<(?:p|h[1-6]|ul|ol|li|a|strong|em|blockquote|table|thead|tbody|tr|td|th|div|br|img|figure|figcaption|pre|code|hr)\b/i.test(
      guide.body,
    );
  const sommaire =
    aHtml && !guide.hasStructuredSteps
      ? buildToc(
          unSeulBlocSources(
            franciserAlts(sansDocumentsInternes(sanitizeContentGenHtml(guide.body)), guide.title),
            aDesSourcesAffichables(guide.citations),
          ),
        )
      : null;
  // Tableaux larges : région défilante atteignable au clavier, comme sur le blog.
  const html = sommaire
    ? envelopperTableaux(prefixerLiensInternes(sommaire.html, "fr"), "Tableau")
    : null;
  const paragraphes = guide.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const toc = guide.hasStructuredSteps
    ? guide.steps.map((s) => ({ id: `step-${s.position}`, text: s.name }))
    : (sommaire?.toc ?? []);
  const { restantes, jsonLd: faqCorps } = faqPageUnique(guide.faqItems, html, updatedIso);
  const questions = itemsPourJsonLd(restantes).map((i) => ({ q: i.question, r: i.answer }));

  const [liees, adjacentes, questionsAssociees] = apercu
    ? [[], { prev: null, next: null }, []]
    : await Promise.all([
        findRelatedArticles({
          currentSlug: slug,
          currentTitle: guide.title,
          locale: "fr",
          limit: 3,
        }),
        loadAdjacentArticlesByType(slug, "fr", "guides"),
        // Mêmes chargeurs que l'ancienne page : vraies questions d'autres articles, termes lus dans le texte.
        loadPeopleAlsoAsk(slug, "fr"),
      ]);
  // Habillage et encarts APRÈS le JSON-LD, la FAQ et le sommaire.
  // Guide en étapes : la liste est d'un seul tenant pour les encarts partenaires, jamais coupée.
  const etapes = guide.hasStructuredSteps ? guide.steps : [];
  const introduction = { html: "", titre: false, coupable: true };
  const htmlEtape = (e: { name: string; text: string }) => `<h2>${e.name}</h2><p>${e.text}</p>`;
  const segments = guide.hasStructuredSteps
    ? [introduction, { html: etapes.map(htmlEtape).join(""), titre: true, coupable: true }]
    : html === null
      ? []
      : segmenter(html);
  const encarts = parrainageActif();
  const partenaires =
    encarts && segments.length > 0
      ? placerDansSegments({ segments, gabarit: "guide", pasDeSystemeEnTete: true })
      : null;
  const bandeaux = guide.hasStructuredSteps ? new Map<number, number>() : bandeauxEtape(segments);
  const sansNumeros = titresDejaNumerotes(segments);
  // Guide en étapes : Systeme.io après la liste si 900 px suivent avant la carte de fin (et le séparent
  // de Finom), sinon après « À lire aussi », sinon rien.
  const lireAussi = liees.length > 0 || adjacentes.prev !== null || adjacentes.next !== null;
  const apresListe = guide.expertQuote ? `<p>${guide.expertQuote.text}</p>` : "";
  const systemeEtapes =
    !guide.hasStructuredSteps || !partenaires
      ? null
      : hauteurEstimee(apresListe) >= ECART_MIN_SYSTEME_PX &&
          partenaires.finomApres !== 1 &&
          (partenaires.finomApres === null ||
            hauteurEstimee(segments[1]?.html ?? "") >= ECART_MIN_SYSTEME_PX)
        ? "liste"
        : lireAussi
          ? "lire-aussi"
          : null;
  // Dans un guide en étapes, l'encart d'action se pose à la fin d'une étape, dans son élément de liste.
  const actions = placesAction(
    guide.hasStructuredSteps
      ? [introduction, ...etapes.map((e) => ({ html: htmlEtape(e), titre: true, coupable: true }))]
      : segments,
    {
      deux: true,
      pris: guide.hasStructuredSteps
        ? []
        : [partenaires?.finomApres ?? null, partenaires?.systemeApres ?? null],
    },
  );
  const apres = (i: number) => (
    <>
      {partenaires?.finomApres === i ? (
        <EncartParrainage maintenant={maintenant} feuille={false} />
      ) : null}
      {partenaires?.systemeApres === i ? (
        <EncartSystemeIo maintenant={maintenant} feuille={false} />
      ) : null}
    </>
  );
  const termes = termesPourTexte(`${guide.title}\n${guide.body}`);

  const photoOk =
    !!guide.featuredImage &&
    (!estUrlPhotoUnsplash(guide.featuredImage) ||
      photoAffichable(guide.featuredImage, {
        nom: guide.photographerName,
        url: guide.photographerUrl,
      }));
  const photo = photoOk ? (guide.featuredImage as string) : urlIllustrationArticle(null);
  const altPhoto = photoOk
    ? (guide.featuredImageAlt ?? guide.title)
    : altIllustrationParCategorie(null);
  const sources = guide.citations.filter((c) => sourceAffichable(c));
  const coupe = guide.title.indexOf(" : ");
  const titre =
    coupe > 0
      ? {
          avant: `${typoFr(guide.title.slice(0, coupe))}\u00a0: `,
          accent: typoFr(guide.title.slice(coupe + 3)),
        }
      : typoFr(guide.title);

  return (
    <CadrePage2027 cle="guide">
      <Feuilles2027 />
      <FeuillePage2027 cle="actualites-corps" />
      {!apercu && paliersIndexable(guide.tier) ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={`/api/markdown/guides/${slug}`}
          title={`${guide.title} (markdown)`}
        />
      ) : null}
      {apercu ? null : (
        <JsonLd
          graphe={[
            jsonLd,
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
                { nom: "Guides", href: "/guides" },
                { nom: guide.title, href: `/guides/${slug}` },
              ]}
            />
            <Link className="ac-retour" href="/fr/guides" prefetch={false}>
              ‹ Guides
            </Link>
            <p className="ac-type">Guide</p>
            <Titre niveau={1} texte={titre} id="hero-heading" large />
            {guide.excerpt ? (
              <p className="ac-chapo-h" data-en-bref>
                {guide.excerpt}
              </p>
            ) : null}
            <p className="ac-by">
              <span>
                Par{" "}
                <Link href={`/fr${byline.href}`} prefetch={false}>
                  {byline.nom}
                </Link>
              </span>
              {sansDates ? null : (
                <span>
                  Publié le{" "}
                  <time dateTime={guide.publishedAt.toISOString()}>
                    {dateLongue(guide.publishedAt)}
                  </time>
                </span>
              )}
              {!sansDates && montreMaj ? (
                <span>
                  Mis à jour le{" "}
                  <time dateTime={guide.updatedAt.toISOString()}>
                    {dateLongue(guide.updatedAt)}
                  </time>
                </span>
              ) : null}
              <span>{guide.readingTimeMinutes} min de lecture</span>
            </p>
            <figure className="ac-fig">
              <Visuel
                src={photo}
                alt={altPhoto}
                prioritaire
                tailles="(min-width: 1024px) 900px, 100vw"
              />
              {photoOk && guide.photographerName ? (
                <figcaption>
                  {estUrlPhotoUnsplash(guide.featuredImage) ? (
                    <UnsplashCredit
                      photographerName={guide.photographerName}
                      photographerUrl={guide.photographerUrl}
                    />
                  ) : (
                    <>Photo : {guide.photographerName}</>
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
                {guide.keyTakeaway ? (
                  <section className="ac-ess" aria-labelledby="t-ess">
                    <h2 id="t-ess">L’essentiel</h2>
                    <p>{guide.keyTakeaway}</p>
                  </section>
                ) : null}
                {toc.length >= 2 ? (
                  <details className="ac-som ac-som-tel">
                    <summary>Dans ce guide</summary>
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
                {guide.hasStructuredSteps ? (
                  <>
                    {apres(0)}
                    <ol className="gg-etapes" data-bandeaux>
                      {etapes.map((s, i) => (
                        <li key={s.position} id={`step-${s.position}`}>
                          <p className="ac-etape">
                            Étape {i + 1} sur {etapes.length}
                          </p>
                          <h2>{s.name}</h2>
                          <p>{s.text}</p>
                          {actions.includes(i + 1) ? (
                            <EncartMilieu2027 depuis="guide-milieu" />
                          ) : null}
                        </li>
                      ))}
                    </ol>
                    {apres(1)}
                    {systemeEtapes === "liste" ? (
                      <EncartSystemeIo maintenant={maintenant} feuille={false} />
                    ) : null}
                  </>
                ) : (
                  <div className={sansNumeros ? "ac-texte ac-texte--sans-num" : "ac-texte"}>
                    {html === null ? (
                      <div className="ac-art">
                        {paragraphes.map((p, i) => (
                          <p key={`p-${i}`}>{p}</p>
                        ))}
                      </div>
                    ) : (
                      segments.map((s, i) => (
                        <Fragment key={i}>
                          {bandeaux.has(i) ? (
                            <p className="ac-etape">
                              Étape {bandeaux.get(i)} sur {bandeaux.size}
                            </p>
                          ) : null}
                          {s.html.trim() ? (
                            <div className="ac-art" dangerouslySetInnerHTML={{ __html: s.html }} />
                          ) : null}
                          {actions.includes(i) ? <EncartMilieu2027 depuis="guide-milieu" /> : null}
                          {apres(i)}
                        </Fragment>
                      ))
                    )}
                  </div>
                )}
                {guide.expertQuote ? (
                  <figure className="ac-ess">
                    <blockquote data-aeo="expert-quote">{guide.expertQuote.text}</blockquote>
                    <figcaption>
                      {guide.expertQuote.name}
                      {guide.expertQuote.title ? `, ${guide.expertQuote.title}` : ""}
                    </figcaption>
                  </figure>
                ) : null}
                {encarts ? (
                  <FinParrainage
                    maintenant={maintenant}
                    cible={partenaires?.finCible ?? true}
                    feuille={false}
                  />
                ) : null}
                <p className="ac-ia">
                  <strong>Rédaction.</strong> {MENTION_GUIDE_2027}{" "}
                  <Link href="/fr/transparence" prefetch={false}>
                    Notre transparence sur l’IA
                  </Link>
                  .
                </p>
                <PartageArticle
                  url={`${SITE_URL}/fr/guides/${slug}`}
                  titre={guide.title}
                  auteurNom={byline.nom}
                  auteurLinkedin={byline.linkedinUrl}
                />
              </div>
              <aside className="ac-aside" aria-label="Sommaire et sources">
                <CarteAction2027 depuis="guide-colonne" />
                {toc.length >= 2 ? (
                  <nav className="ac-som" aria-labelledby="t-som">
                    <b id="t-som">Dans ce guide</b>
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
                            {libelleSource({ title: c.name, url: c.url })}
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
        <Section fond="sable" id="faq" etiquette="t-faq">
          <Titre niveau={2} texte={{ avant: "Vos ", accent: "questions" }} id="t-faq" />
          <Faq
            id="faq-guide"
            questions={questions}
            jsonLd={!apercu && faqCorps === null}
            premiereOuverte
          />
        </Section>
      ) : null}

      {questionsAssociees.length > 0 ? (
        <Section id="questions-liees" etiquette="t-questions-liees">
          <Titre
            niveau={2}
            texte={{ avant: "Questions ", accent: "liées" }}
            id="t-questions-liees"
          />
          <nav data-aeo="people-also-ask" aria-label="Questions liées">
            <ul className="gg-chips">
              {questionsAssociees.map((q) => (
                <li key={q.href}>
                  <a className="gg-chip" href={q.href}>
                    {q.question}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </Section>
      ) : null}

      <Section id="suite" etiquette="t-suite">
        <Titre niveau={2} texte={{ avant: "Pour aller plus ", accent: "loin" }} id="t-suite" />
        <ul className="gg-chips">
          {SUITE_GUIDE.map((l) => (
            <li key={l.href}>
              <Link className="gg-chip" href={l.href} prefetch={false}>
                {l.nom}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {termes.length > 0 ? (
        <Section fond="sable" id="glossaire" etiquette="t-glossaire">
          <Titre
            niveau={2}
            texte={{ avant: "Les mots clés de ce guide, ", accent: "expliqués simplement" }}
            id="t-glossaire"
          />
          <nav data-maillage="glossaire" aria-labelledby="t-glossaire">
            <ul className="gg-chips">
              {termes.map((t) => (
                <li key={t.slug}>
                  <Link className="gg-chip" href={`/fr/glossaire/${t.slug}`} prefetch={false}>
                    {t.term} : définition simple et exemple
                  </Link>
                </li>
              ))}
            </ul>
            <p className="ac-plus">
              <Link className="ac-lien" href="/fr/glossaire" prefetch={false}>
                Voir tout le glossaire de l’IA en entreprise
              </Link>
            </p>
          </nav>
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
            <Link className="ac-lien" href="/fr/guides" prefetch={false}>
              Tous les guides
            </Link>
          </p>
        </Section>
      ) : null}

      {systemeEtapes === "lire-aussi" ? (
        <div className="p27-sec">
          <div className="p27-in">
            <EncartSystemeIo maintenant={maintenant} feuille={false} />
          </div>
        </div>
      ) : null}

      {apercu ? null : (
        <>
          <InfographiesDeLaPage chemin={`/fr/guides/${slug}`} locale="fr" />

          <ArticleNewsletterInline locale="fr" source="guides-fin-article" />
        </>
      )}

      <LiensCommerciaux contexte="guide" slug={slug} depuis="guide" />

      <FinNuit2027
        titre={{ avant: "Des étapes au ", accent: "premier gain" }}
        depuis="guide"
        ligne="Un échange, en visio ou par téléphone, gratuit et sans engagement."
      />
    </CadrePage2027>
  );
}
