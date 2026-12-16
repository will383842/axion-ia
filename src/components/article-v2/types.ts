/**
 * Types partagés des gabarits d'articles (S2). Isolés de `ArticleGabarit.tsx`
 * pour que les huit fichiers de gabarit et l'aiguillage ne s'importent pas en
 * cercle. `ArticleGabarit.tsx` les ré-exporte (compatibilité avec S1).
 */
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/routing";
import type { TocItem } from "@/components/seo/ArticleTOC";
import type { ArticlePrevNext } from "@/components/content-gen/ArticlePrevNext";
import type { ArticlePeopleAlsoAsk } from "@/components/content-gen/ArticlePeopleAlsoAsk";
import type { EncartEnVideo } from "@/components/videos/EncartEnVideo";
import type { SuggestedContent } from "@/components/suggested/SuggestedContent";
import type { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";
import type { BylineAuteurArticle } from "@/lib/blog/auteur-article-byline";

/** Liste des codes de gabarit : le contrôle « téléphone » (tests/e2e) boucle dessus. */
export { GABARITS_ARTICLE } from "@/server/content-gen/blog/gabarits";

type ProprietesCommunes<T> = T extends (props: infer P) => unknown ? P : never;

/** Bloc de corps d'un article en fichier (prose brute, hors HTML). */
export type BlocCorps =
  | { readonly kind: "ol"; readonly items: ReadonlyArray<string> }
  | { readonly kind: "p"; readonly text: string };

export interface ArticleGabaritProps {
  readonly gabarit: GabaritArticle;
  readonly view: BlogArticleView;
  readonly locale: Locale;
  /** HTML du corps (article en base), brut : sanitisé, ancres des H2 posées. */
  readonly html: string | null;
  /** Corps d'un article en fichier, quand `html` est null. */
  readonly blocs: ReadonlyArray<BlocCorps> | null;
  /** Table des matières brute (H2 posés par `buildToc`, ou extraction FS). */
  readonly tocItems: ReadonlyArray<TocItem>;
  readonly pageUrl: string;
  readonly chapo: string | null;
  readonly titre: { readonly lead: string; readonly em?: string | undefined };
  readonly tldr: string | null;
  readonly filAriane: ReadonlyArray<{ readonly href: string; readonly label: string }>;
  readonly auteurHref: string;
  readonly bylineAuteur: BylineAuteurArticle;
  readonly emettreJsonLdAuteur: boolean;
  readonly sourcesVerifiees: Date | null;
  readonly villeAncree: { readonly href: string; readonly nom: string } | null;
  readonly precedentSuivant: ProprietesCommunes<typeof ArticlePrevNext>["prev"] extends infer P
    ? { readonly prev: P; readonly next: P }
    : never;
  readonly questionsAssociees: ProprietesCommunes<typeof ArticlePeopleAlsoAsk>["items"];
  readonly suggestions: ProprietesCommunes<typeof SuggestedContent> extends { items: infer I }
    ? I
    : never;
  readonly themeEncart: ProprietesCommunes<typeof EncartEnVideo>["theme"] | null;
  /** Nœuds JSON-LD déjà calculés par la page (identiques à ceux de la V1). */
  readonly jsonLd: ReadonlyArray<object>;
  /**
   * Bloc « Infographies » de la page (lot S-3 du plan des images d'épingle) : un nœud déjà construit par
   * la page, rendu par l'aiguillage après le gabarit. Absent (ou nœud vide) = rien ne change.
   */
  readonly infographies?: ReactNode;
  /** Vrai : la page émet UN SEUL `FAQPage` (corps + questions restantes) ; `ArticleFaq` n'émet pas le sien. */
  readonly faqJsonLdParLaPage?: boolean;
}

/** Date d'actualité : ISO pour `<time datetime>`, texte lisible déjà formaté (fr-FR, UTC). */
export interface DateActualite {
  readonly iso: string;
  readonly lisible: string;
}

/**
 * Données du gabarit « Actualité » (PR M-A1), calculées par `/actualites/[slug]/page.tsx`
 * (aucune requête ici). Le JSON-LD est celui de la V1, inchangé.
 */
export interface ArticleActualiteProps {
  /** Vrai : la page émet UN SEUL `FAQPage` (corps + questions restantes) ; `ArticleFaq` n'émet pas le sien. */
  readonly faqJsonLdParLaPage?: boolean;
  readonly locale: Locale;
  /** H3 : `<link rel="alternate" type="text/markdown">` seulement si la page est indexable (tier 1). */
  readonly lienMarkdown?: boolean;
  readonly slug: string;
  readonly titre: { readonly lead: string; readonly em?: string | undefined };
  readonly titreComplet: string;
  readonly chapo: string | null;
  readonly categorie: string;
  readonly publieLe: (DateActualite & { readonly jour: string }) | null;
  readonly misAJourLe: DateActualite | null;
  /** Minutes de lecture estimées sur le corps ; absent si le corps est vide. */
  readonly minutesLecture: number | null;
  /** Source d'origine (`newsSourceName` / `newsSourceUrl`) ; absente si non tracée. */
  readonly source: { readonly nom: string; readonly url: string | null } | null;
  readonly photo: {
    readonly src: string | null;
    readonly alt: string | null;
    readonly photographerName: string | null;
    readonly photographerUrl: string | null;
  };
  readonly tldr: string | null;
  /** « Point clé » existant (`Article.keyTakeaway`) : première carte du triptyque. */
  readonly pointCle: string | null;
  /** HTML du corps, sanitisé, ancres des H2 posées ; null → `paragraphes`. */
  readonly html: string | null;
  readonly paragraphes: ReadonlyArray<string>;
  readonly tocItems: ReadonlyArray<TocItem>;
  readonly pageUrl: string;
  readonly filAriane: ReadonlyArray<{ readonly href: string; readonly label: string }>;
  readonly faqItems: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  readonly citations: ReadonlyArray<{ readonly name: string; readonly url: string }>;
  readonly expertQuote: { name: string; title: string | null; text: string } | null;
  readonly dateMiseAJourIso: string | null;
  readonly bylineAuteur: BylineAuteurArticle;
  readonly questionsAssociees: ProprietesCommunes<typeof ArticlePeopleAlsoAsk>["items"];
  readonly suggestions: ProprietesCommunes<typeof SuggestedContent> extends { items: infer I }
    ? I
    : never;
  readonly precedentSuivant: ProprietesCommunes<typeof ArticlePrevNext>["prev"] extends infer P
    ? { readonly prev: P; readonly next: P }
    : never;
  readonly jsonLd: ReadonlyArray<object>;
}

/** Étape structurée d'un guide (`parseStepsFromBody`) : un chapitre. */
export interface EtapeGuide {
  readonly position: number;
  readonly name: string;
  readonly text: string;
}

/**
 * Données du gabarit « Guide pilier » (PR M-GU1), calculées par `/guides/[slug]/page.tsx`
 * (aucune requête ici). Le JSON-LD est celui de la V1, inchangé.
 */
export interface ArticleGuidePilierProps {
  readonly locale: Locale;
  /** H3 : `<link rel="alternate" type="text/markdown">` seulement si la page est indexable (tier 1). */
  readonly lienMarkdown?: boolean;
  readonly slug: string;
  readonly titreComplet: string;
  readonly titre: { readonly lead: string; readonly em?: string | undefined };
  /** Réponse rapide (`excerpt`), rendue en « En bref » ; jamais doublée en chapô. */
  readonly tldr: string | null;
  readonly publieLe: { readonly iso: string; readonly lisible: string };
  /** Seulement si le jour de mise à jour est postérieur au jour de publication. */
  readonly misAJourLe: { readonly iso: string; readonly lisible: string } | null;
  /** Dernière écriture de la traduction (jour ISO), pour le `dateModified` de la FAQ (V1). */
  readonly dateMiseAJourIso: string;
  /** Étapes structurées (≥ 2) = chapitres ; vide : corps libre. */
  readonly etapes: ReadonlyArray<EtapeGuide>;
  readonly html: string | null;
  readonly paragraphes: ReadonlyArray<string>;
  /** Sommaire de la V1 : une entrée `step-N` par étape. */
  readonly tocItems: ReadonlyArray<TocItem>;
  readonly photo: {
    readonly src: string | null;
    readonly alt: string | null;
    readonly photographerName: string | null;
    readonly photographerUrl: string | null;
  };
  readonly pointCle: string | null;
  readonly expertQuote: { name: string; title: string | null; text: string } | null;
  readonly faqItems: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  readonly citations: ReadonlyArray<{ readonly name: string; readonly url: string }>;
  readonly pageUrl: string;
  readonly filAriane: ReadonlyArray<{ readonly href: string; readonly label: string }>;
  readonly bylineAuteur: BylineAuteurArticle;
  readonly questionsAssociees: ProprietesCommunes<typeof ArticlePeopleAlsoAsk>["items"];
  readonly suggestions: ProprietesCommunes<typeof SuggestedContent> extends { items: infer I }
    ? I
    : never;
  readonly precedentSuivant: ProprietesCommunes<typeof ArticlePrevNext>["prev"] extends infer P
    ? { readonly prev: P; readonly next: P }
    : never;
  readonly termesLies: ProprietesCommunes<typeof TermesGlossaireLies>["termes"];
  readonly jsonLd: ReadonlyArray<object>;
}
