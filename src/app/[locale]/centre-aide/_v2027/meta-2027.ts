/**
 * Métadonnées du centre d'aide v2027 : mêmes URL, mêmes canoniques, mêmes hreflang, mêmes titres que l'ancien code
 * (`buildProductMetadata`) ; la description d'un article suit l'extrait corrigé (surcouche), bornée en longueur.
 */
import type { Metadata } from "next";

import { buildProductMetadata, truncateMetaDescription } from "@/lib/seo";

import { HUB_AIDE } from "./contenu-2027";
import type { ArticleAide } from "./donnees";
import { THEMES_VISUEL } from "./structure-2027";

export async function metaHubAide(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/centre-aide",
    title: HUB_AIDE.titreMeta,
    description: HUB_AIDE.descriptionMeta,
    alternates: { fr: "/centre-aide", en: "/help" },
  });
}

/**
 * Une description écrite par thème (audit GEO du 22/12/2026, § 3.5) : l'ancienne forme « Articles d'aide Axion-IA.com dans
 * la catégorie X. » était presque identique d'un thème à l'autre. Clé : slug du thème. Un thème absent de la table garde
 * une phrase bâtie sur son nom.
 */
export const DESCRIPTIONS_THEMES_AIDE: Readonly<Record<string, string>> = {
  "avant-l-intervention":
    "Avant une intervention d’Axion-IA.com : les tâches à cibler, les personnes à réunir, les documents à rassembler. Les réponses du centre d’aide.",
  "comprendre-un-audit-ia":
    "Comprendre un audit IA d’Axion-IA.com : ce qu’il couvre, les gains chiffrés et classés, le plan par priorité. Les réponses du centre d’aide.",
  "implementation-ia":
    "Mise en place de l’IA avec Axion-IA.com : les quatre phases, du cadrage à la mise en service, et ce qui se passe entre deux. Centre d’aide.",
  "facturation-tva":
    "Facturation et TVA chez Axion-IA.com : devis écrit, acompte, paiement par virement, TVA française au taux en vigueur. Le centre d’aide.",
  "securite-donnees":
    "Sécurité et données chez Axion-IA.com : hébergement dans l’Union européenne, RGPD, aucun partage sans votre accord. Les réponses du centre d’aide.",
  livraison:
    "Après la mise en service : ce que vous recevez (code, documentation) et la maintenance optionnelle, sur devis. Les réponses du centre d’aide.",
};

/** Title et description propres à chacun des six articles (title servi de 30 à 60 caractères). Clé : slug de l'article. */
export const METAS_ARTICLES_AIDE: Readonly<Record<string, { titre: string; description: string }>> =
  {
    "preparer-une-intervention": {
      titre: "Préparer une intervention IA : 4 préparatifs",
      description:
        "Préparer une intervention IA d’Axion-IA.com : 3 à 5 tâches à cibler, les participants à réunir, les documents à rassembler, la journée à réserver.",
    },
    "perimetre-audit-ia": {
      titre: "Périmètre d’un audit IA : ce qu’il couvre",
      description:
        "Le périmètre d’un audit IA d’Axion-IA.com : état des lieux, tâches où l’IA fait gagner du temps, gains chiffrés, plan par priorité, données et outils.",
    },
    "phases-implementation": {
      titre: "Mise en place de l’IA : les 4 phases",
      description:
        "Mise en place de l’IA en 4 phases avec Axion-IA.com : cadrage, premier essai, tests, mise en service. Ce qui se passe à chaque étape, et votre rôle.",
    },
    "facturation-tva": {
      titre: "Facturation et TVA : comment ça marche",
      description:
        "Facturation chez Axion-IA.com : devis écrit, acompte, paiement au fur et à mesure par virement, TVA française au taux en vigueur, facture PDF.",
    },
    "securite-donnees": {
      titre: "Sécurité de vos données : nos protections",
      description:
        "Vos données chez Axion-IA.com : hébergement dans l’Union européenne, RGPD, aucun partage avec des tiers sans votre accord, échantillons anonymisés.",
    },
    "support-post-livraison": {
      titre: "Après la mise en service : la suite",
      description:
        "Après la mise en service, vous recevez le code et la documentation. La maintenance est optionnelle, sur devis : ce que prévoit Axion-IA.com.",
    },
  };

/** Nom de thème trop court pour un title seul (« Livraison ») : complété par ce que la page explique. */
const TITRES_THEMES_AIDE: Readonly<Record<string, string>> = {
  livraison: "Livraison et suite du projet",
};

export async function metaCategorieAide(slug: string, nom: string): Promise<Metadata> {
  // Un seul nom par thème : celui que la page affiche en H1 (« Mise en place de l’IA »), pas le libellé d'origine.
  const nomAffiche = THEMES_VISUEL[slug]?.h1 ?? nom;
  return buildProductMetadata({
    locale: "fr",
    path: `/centre-aide/categorie/${slug}`,
    title: `${TITRES_THEMES_AIDE[slug] ?? nomAffiche} : centre d’aide · Axion-IA.com`,
    description:
      DESCRIPTIONS_THEMES_AIDE[slug] ??
      `${nomAffiche} : les réponses du centre d’aide d’Axion-IA.com, article par article.`,
    alternates: { fr: `/centre-aide/categorie/${slug}`, en: `/help/category/${slug}` },
  });
}

export async function metaArticleAide(a: ArticleAide): Promise<Metadata> {
  const propre = METAS_ARTICLES_AIDE[a.slug];
  return buildProductMetadata({
    locale: "fr",
    path: `/centre-aide/${a.slug}`,
    title: propre ? `${propre.titre} · Axion-IA.com` : `${a.titre} · Aide Axion-IA.com`,
    description: propre?.description ?? truncateMetaDescription(a.extrait),
    alternates: { fr: `/centre-aide/${a.slug}`, en: `/help/${a.slug}` },
    ogType: "article",
  });
}
