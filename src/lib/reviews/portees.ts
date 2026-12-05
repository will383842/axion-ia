// Portée de chaque bloc d'avis clients (lot L3, plan § 3.4 et § 7 C1, § 8 M18).
// Un bloc n'apparaît que si SA portée compte au moins BLOC_MIN_COUNT (3) avis publiés.
// Fichier PUR : aucune lecture de base, testable seul.

import type { OffreAvis } from "./offres";

export type PorteeBloc =
  /** Tous les avis clients. */
  | { readonly genre: "tous" }
  /** Une ou plusieurs prestations. */
  | { readonly genre: "offres"; readonly offres: readonly OffreAvis[] }
  /** Un secteur d'activité du client. */
  | { readonly genre: "secteur"; readonly secteur: string }
  /** Une ville ; repli sur son département quand la ville a moins de 3 avis. */
  | { readonly genre: "ville"; readonly citySlug: string; readonly departementCode?: string };

/** Pages qui portent un bloc. Toute autre page n'en porte AUCUN (voir PAGES_SANS_BLOC). */
export type PageAvecBloc =
  | "accueil"
  | "journee-ia"
  | "un-a-un"
  | "implementation"
  | "formations"
  | "formation-fiche"
  | "formations-entreprise"
  | "audit"
  | "prix-audit"
  | "sites-web-augmentes"
  | "appel"
  | "a-propos"
  | "tarifs"
  | "cas-concrets";

/** Portées fixes, par page. Secteur et ville se construisent avec `porteeSecteur` / `porteeVille`. */
export const PORTEES: Readonly<Record<PageAvecBloc, PorteeBloc>> = {
  accueil: { genre: "tous" },
  "journee-ia": { genre: "offres", offres: ["journee_ia"] },
  "un-a-un": { genre: "offres", offres: ["un_a_un"] },
  // « Mise en place » : la transformation de l'entreprise est notée sur cette page.
  implementation: { genre: "offres", offres: ["implementation", "transformation"] },
  formations: { genre: "offres", offres: ["formation"] },
  "formation-fiche": { genre: "offres", offres: ["formation"] },
  "formations-entreprise": { genre: "offres", offres: ["formation"] },
  audit: { genre: "offres", offres: ["audit"] },
  "prix-audit": { genre: "offres", offres: ["audit"] },
  "sites-web-augmentes": { genre: "offres", offres: ["site_web"] },
  // C1 : bloc court aussi sur /appel (portée « tous »), sans dépasser le budget de poids.
  appel: { genre: "tous" },
  "a-propos": { genre: "tous" },
  tarifs: { genre: "tous" },
  "cas-concrets": { genre: "tous" },
};

/**
 * Pages qui ne portent JAMAIS un bloc d'avis clients (M18) : textes juridiques, blog,
 * espace apporteur, carrières côté client. Les avis des collaborateurs ont leur propre
 * bloc (lot L7), jamais celui-ci.
 */
export const PAGES_SANS_BLOC: readonly string[] = [
  "mentions-legales",
  "conditions-generales",
  "politique-confidentialite",
  "cookies",
  "blog",
  "portail",
  "apporteur-affaires",
  "devenir-commercial-ia",
  "carrieres",
];

export const porteeSecteur = (secteur: string): PorteeBloc => ({ genre: "secteur", secteur });

export const porteeVille = (citySlug: string, departementCode?: string): PorteeBloc =>
  departementCode ? { genre: "ville", citySlug, departementCode } : { genre: "ville", citySlug };

/** Ancienne ligne de service → portée (pour le réexport `ServiceReviewsSection`). */
export function porteeDeLigneService(ligne: string): PorteeBloc {
  switch (ligne) {
    case "audits":
      return PORTEES.audit;
    case "interventions_formations":
      return PORTEES.formations;
    case "implementations":
      return PORTEES.implementation;
    case "un_a_un":
      return PORTEES["un-a-un"];
    case "sites_web_augmentes":
      return PORTEES["sites-web-augmentes"];
    default:
      return PORTEES.accueil;
  }
}
