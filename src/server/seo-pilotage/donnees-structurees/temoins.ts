import { TYPE_JOB_POSTING } from "../adaptateur/axion-lib-seo-job-posting";

/**
 * Pages témoins : une par gabarit (P-dc-1). `chemin` fixe, ou `motif` résolu par le plan du site
 * (première adresse dont le chemin satisfait le motif). Chemins du site seulement : rien de personnel.
 */
export interface Temoin {
  readonly gabarit: string;
  readonly chemin?: string;
  readonly motif?: RegExp;
  readonly attendus?: ReadonlyArray<string>;
  readonly forum?: boolean;
}

export const TEMOINS: ReadonlyArray<Temoin> = [
  { gabarit: "accueil", chemin: "/fr", attendus: ["WebPage", "BreadcrumbList"] },
  { gabarit: "a-propos", chemin: "/fr/a-propos", attendus: ["BreadcrumbList"] },
  { gabarit: "faq", chemin: "/fr/faq", attendus: ["BreadcrumbList"] },
  { gabarit: "carrieres", chemin: "/fr/carrieres", attendus: ["BreadcrumbList"] },
  { gabarit: "carrieres-offre", motif: /^\/fr\/carrieres\/[^/]+$/, attendus: [TYPE_JOB_POSTING] },
  { gabarit: "contact", chemin: "/fr/contact", attendus: ["BreadcrumbList"] },
  { gabarit: "tarifs", chemin: "/fr/tarifs", attendus: ["BreadcrumbList"] },
  { gabarit: "audit", chemin: "/fr/audit", attendus: ["BreadcrumbList"] },
  { gabarit: "formations", chemin: "/fr/formations", attendus: ["BreadcrumbList"] },
  {
    gabarit: "formation",
    motif: /^\/fr\/formations\/(?!(?:metiers|secteurs|entreprise|tarifs|par-ville)$)[^/]+$/,
    attendus: ["BreadcrumbList"],
  },
  { gabarit: "blog", chemin: "/fr/blog", attendus: ["BreadcrumbList"] },
  { gabarit: "article", motif: /^\/fr\/blog\/(?!categorie$)[^/]+$/, attendus: ["BreadcrumbList"] },
  { gabarit: "guides", chemin: "/fr/guides", attendus: ["BreadcrumbList"] },
  { gabarit: "guide", motif: /^\/fr\/guides\/[^/]+$/, attendus: ["BreadcrumbList"] },
  { gabarit: "glossaire", chemin: "/fr/glossaire", attendus: ["BreadcrumbList"] },
  { gabarit: "secteurs", chemin: "/fr/secteurs", attendus: ["BreadcrumbList"] },
  { gabarit: "implantations", chemin: "/fr/implantations", attendus: ["BreadcrumbList"] },
  { gabarit: "ville", motif: /^\/fr\/implantations\/[^/]+\/[^/]+$/, attendus: ["BreadcrumbList"] },
  { gabarit: "equipe", chemin: "/fr/equipe", attendus: ["BreadcrumbList"] },
  { gabarit: "equipe-fiche", motif: /^\/fr\/equipe\/[^/]+$/, attendus: ["Person"] },
  { gabarit: "centre-aide", chemin: "/fr/centre-aide", attendus: ["BreadcrumbList"] },
  { gabarit: "cas-concrets", chemin: "/fr/cas-concrets", attendus: ["BreadcrumbList"] },
  { gabarit: "cas-usage", chemin: "/fr/ce-que-l-ia-fait", attendus: ["BreadcrumbList"] },
  { gabarit: "galerie", chemin: "/fr/galerie", attendus: ["BreadcrumbList"] },
  { gabarit: "videos", chemin: "/fr/videos", attendus: ["BreadcrumbList"] },
  { gabarit: "mentions-legales", chemin: "/fr/mentions-legales" },
];

/**
 * Registre des absences voulues : type attendu qu'un gabarit NE déclare volontairement PAS.
 * Chaque entrée dit pourquoi ; une absence non listée est une erreur.
 */
export const ABSENCES_VOULUES: Readonly<
  Record<string, ReadonlyArray<{ type: string; raison: string }>>
> = {
  accueil: [{ type: "BreadcrumbList", raison: "La racine n'a pas de fil d'Ariane." }],
};

export function absencesDe(gabarit: string): string[] {
  return (ABSENCES_VOULUES[gabarit] ?? []).map((a) => a.type);
}
