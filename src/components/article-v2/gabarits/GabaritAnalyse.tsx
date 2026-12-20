/**
 * Gabarit « Analyse » (défaut et repli) — mise en page de référence de S2.
 * Les sept autres fichiers de `gabarits/` rendent cette même mise en page tant
 * que leur PR (G2…G8) n'est pas livrée ; chacune ne modifie que SON fichier,
 * sa feuille `src/styles/article-v2/<code>.css` et ses messages.
 *
 * Ordre de lecture = ordre du DOM (PLAN §4) : fil d'Ariane, en-tête, image,
 * réponse directe, point clé, sommaire, corps, citation, FAQ, sources et
 * méthode, carte auteur, badge Qualiopi, mention IA, partage, questions
 * associées, articles liés, précédent/suivant, vidéo, newsletter, CTA.
 */
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import "@/styles/article-v2/analyse.css";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { preparerCorpsAnalyse } from "@/lib/blog/analyse";
import { Link } from "@/i18n/navigation";
import { AnswerCard } from "@/components/marketing/AnswerCard";
import { AiContentDisclaimer } from "@/components/marketing/AiContentDisclaimer";
import { JsonLd } from "@/components/marketing/JsonLd";
import { ancrageFaq, relierGraphe } from "@/lib/seo/gabarits-articles-jsonld";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { ArticleTOC } from "@/components/seo/ArticleTOC";
import { AuthorByline } from "@/components/knowledge/public/AuthorByline";
import { QualiopiContentBadge } from "@/components/qualiopi/QualiopiContentBadge";
import { ArticleFaq } from "@/components/content-gen/ArticleFaq";
import { ArticleSources } from "@/components/content-gen/ArticleSources";
import { ArticleKeyTakeaway } from "@/components/content-gen/ArticleKeyTakeaway";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { ArticleShareBar } from "@/components/content-gen/ArticleShareBar";
import { ArticleTransparencyBlock } from "@/components/content-gen/ArticleTransparencyBlock";
import { ArticlePrevNext } from "@/components/content-gen/ArticlePrevNext";
import { ArticlePeopleAlsoAsk } from "@/components/content-gen/ArticlePeopleAlsoAsk";
import { ArticleNewsletterInline } from "@/components/content-gen/ArticleNewsletterInline";
import { EncartEnVideo } from "@/components/videos/EncartEnVideo";
import { SuggestedContent } from "@/components/suggested/SuggestedContent";
import { BarreProgression } from "../BarreProgression";
import { HerosArticle } from "../HerosArticle";
import { PhotoArticle } from "../PhotoArticle";
import { MiseEnPageLecture } from "../MiseEnPageLecture";
import { CorpsArticle } from "../CorpsArticle";
import { PiedArticle } from "../PiedArticle";
import { ColonneActionsConnectee } from "../ColonneActionsConnectee";
import {
  CtaMilieu,
  type LienSecondaire,
  type PrincipalCta,
  type SecondaireCta,
} from "../CtaMilieu";
import { CtaFin } from "../CtaFin";
import { envelopperTableaux } from "@/server/content-gen/blog/transformations";
import type { ArticleGabaritProps } from "../types";

const avecTableauxDefilants = (html: string | null | undefined): string | null =>
  html ? envelopperTableaux(html, "Tableau de données") : null;

interface MiseEnPageAnalyseProps {
  readonly p: ArticleGabaritProps;
  /** Bouton principal de l'encart du milieu, propre au gabarit (PLAN §15.3). */
  readonly cta: PrincipalCta;
  /** Lien secondaire de l'encart du milieu (défaut : l'autre bouton). */
  readonly ctaSecondaire?: SecondaireCta | LienSecondaire;
  /** Blocs propres au gabarit, rendus dans l'ouverture juste après « En bref ». */
  readonly ouvertureExtra?: ReactNode;
  /** Enveloppe du corps (ex. variable CSS d'un compteur) ; défaut : le corps tel quel. */
  readonly enveloppeCorps?: (corps: ReactNode) => ReactNode;
  /** Blocs rendus juste après le corps, avant l'encart du milieu. */
  readonly apresCorps?: ReactNode;
  /** Signe de l'en-tête, tiré du contenu (jamais un chiffre fixe) ; absent : celui par défaut. */
  readonly signe?: { readonly grand: string; readonly legende: string } | null;
}

/** Cible des liens « Revenir au sommaire » (pastille vide posée avant le sommaire). */
const ANCRE_SOMMAIRE = "sommaire-article";

export function MiseEnPageAnalyse({
  p,
  cta,
  ctaSecondaire,
  ouvertureExtra,
  enveloppeCorps,
  apresCorps,
  signe,
}: MiseEnPageAnalyseProps) {
  const t = useTranslations("articleV2");
  const c = useTranslations("articleGabarits.commun");
  const a = useTranslations("articleGabarits.analyse");
  const { view, locale: loc } = p;

  // Repères posés sur le corps HTML (numéros, relance, retours) et coupe avant la 4e section :
  // l'encart du milieu s'insère après la 3e. Un article en fichier garde ses blocs tels quels.
  // Un gabarit qui enveloppe le corps ou pose des blocs après lui (Sélection) le garde entier.
  // Tableaux enveloppés UNE seule fois sur le corps entier (avant la coupe) : les identifiants de
  // légende (`cap-N`) restent uniques d'une moitié à l'autre.
  const htmlCorps = avecTableauxDefilants(p.html);
  const corps =
    htmlCorps && !enveloppeCorps && !apresCorps
      ? preparerCorpsAnalyse(htmlCorps, {
          ancreLabel: (titre) => a("ancreLabel", { titre }),
          relanceLibelle: a("relance"),
          retourLibelle: p.tocItems.length >= 2 ? a("retourSommaire") : null,
          ancreSommaire: ANCRE_SOMMAIRE,
        })
      : null;

  const sommaire =
    p.tocItems.length >= 2 ? (
      <>
        <span id={ANCRE_SOMMAIRE} />
        <ArticleTOC
          items={[...p.tocItems]}
          pageUrl={p.pageUrl}
          locale={loc}
          variante="v2"
          cibleTactile
          libelle={c("sommaire")}
        />
      </>
    ) : null;

  const ouverture = (
    <>
      <HerosArticle
        gabarit={p.gabarit}
        categorie={view.category}
        titre={p.titre}
        chapo={p.chapo}
        auteur={view.author}
        auteurHref={p.auteurHref}
        publieLe={view.publishedAt}
        misAJourLe={view.updatedAt ?? null}
        tempsLecture={view.readingTime}
        pageUrl={p.pageUrl}
        titreArticle={view.title}
        {...(signe !== undefined ? { signe } : {})}
      />
      <div className="article__ouverture">
        <PhotoArticle
          gabarit={p.gabarit}
          src={view.featuredImage ?? null}
          alt={view.featuredImageAlt ?? null}
          titre={view.title}
          photographerName={view.photographerName}
          photographerUrl={view.photographerUrl}
          largeur={view.featuredImageWidth}
          hauteur={view.featuredImageHeight}
        />
        {p.tldr ? (
          <AnswerCard locale={loc} variante="v2" libelle={c("enBref")}>
            {p.tldr}
          </AnswerCard>
        ) : null}
        {ouvertureExtra}
      </div>
    </>
  );

  return (
    <div data-gabarit={p.gabarit}>
      <BarreProgression />
      {paliersIndexable(view.tier) ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={`/api/markdown/blog/${view.slug}`}
          title={`${view.title} (markdown)`}
        />
      ) : null}
      <Breadcrumbs items={[...p.filAriane]} variante="v2" />
      <MiseEnPageLecture
        ouverture={ouverture}
        sommaire={sommaire}
        colonne={<ColonneActionsConnectee gabarit={p.gabarit} />}
      >
        <ArticleKeyTakeaway text={view.keyTakeaway} locale={loc} />
        {/* Les <table> du corps défilent dans un cadre focusable (`.table-scroll`) : sans lui, un tableau
            large fait défiler toute la page sur téléphone (WCAG 1.4.10). */}
        {(enveloppeCorps ?? ((c: ReactNode) => c))(
          <CorpsArticle html={corps ? corps.avant : htmlCorps} blocs={p.blocs} />,
        )}
        {apresCorps}
        <CtaMilieu gabarit={p.gabarit} principal={cta} secondaire={ctaSecondaire} />
        {corps?.apres ? <CorpsArticle html={corps.apres} blocs={null} /> : null}
        <ArticleExpertQuote quote={view.expertQuote} locale={loc} />
        <ArticleFaq
          ancrage={ancrageFaq(p.jsonLd, p.pageUrl)}
          items={view.faqItems}
          sansJsonLd={p.faqJsonLdParLaPage === true}
          locale={loc}
          dateModified={view.updatedAt ?? view.publishedAt}
          variante="v2"
          titre={c("faqTitre")}
        />
        {p.themeEncart ? <EncartEnVideo theme={p.themeEncart} variante="article-v2" /> : null}
        <PiedArticle>
          <ArticleSources
            items={view.citations}
            locale={loc}
            lastVerified={p.sourcesVerifiees ? p.sourcesVerifiees.toISOString().slice(0, 10) : null}
          />
          <ArticleTransparencyBlock
            lastVerified={p.sourcesVerifiees}
            updateCycleDays={90}
            locale={loc}
          />
          <AuthorByline
            authorName={p.bylineAuteur.nom}
            authorSlug={p.bylineAuteur.slug}
            authorLinkedinUrl={p.bylineAuteur.linkedinUrl}
            authorAvatarUrl={p.bylineAuteur.avatarUrl}
            authorBio={p.bylineAuteur.bio}
            publishedAt={view.publishedAt ? new Date(view.publishedAt) : null}
            lastReviewedAt={view.updatedAt ? new Date(view.updatedAt) : null}
            emitJsonLd={p.emettreJsonLdAuteur}
            locale={loc}
          />
          <QualiopiContentBadge locale={loc} />
          <AiContentDisclaimer locale={loc} />
          <ArticleShareBar url={p.pageUrl} title={view.title} locale={loc} />
          {p.villeAncree ? (
            <p className="text-fg-muted text-sm">
              {t("cityPrefix")}
              <Link href={p.villeAncree.href as never} className="underline">
                {t("cityLink", { ville: p.villeAncree.nom })}
              </Link>
              {t("citySuffix")}
            </p>
          ) : null}
          <ArticlePeopleAlsoAsk items={p.questionsAssociees} locale={loc} />
        </PiedArticle>
      </MiseEnPageLecture>

      <div className="conteneur">
        <SuggestedContent
          variant="articles"
          items={p.suggestions}
          eyebrow={t("relatedEyebrow")}
          title={t("relatedTitle")}
          tone="sand"
          emitJsonLd
          jsonLdId={`${p.pageUrl}#a-lire-aussi`}
        />
        <ArticlePrevNext
          prev={p.precedentSuivant.prev}
          next={p.precedentSuivant.next}
          locale={loc}
        />
        <ArticleNewsletterInline locale={loc} source="blog-fin-article" />
        <CtaFin gabarit={p.gabarit} />
      </div>

      {relierGraphe(p.jsonLd, {
        pageUrl: p.pageUrl,
        locale: loc,
        nom: view.title,
        filAriane: p.filAriane,
        photoAffichee: view.featuredImage,
      }).map((noeud, i) => (
        <JsonLd key={i} data={noeud as never} />
      ))}
    </div>
  );
}

export function GabaritAnalyse(p: ArticleGabaritProps) {
  return <MiseEnPageAnalyse p={p} cta="diagnostic" />;
}
