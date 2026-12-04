// Liste FERMÉE des pages qui portent le bloc « Infographies » (plan § 3.2, décision W3 = A).
//
// Une épingle qui vise une page hors de cette liste est refusée en 422 (avec alerte côté
// Studio), jamais en silence. On élargit la liste par un lot S-6 explicite, jamais depuis
// la PR qui « découvre » la page. S-1 ne fait que DÉCLARER : ni composant, ni pose (S-3).

import { AUTOMATISATION_SLUGS } from "@/content/automatisations";
import { CLIENT_SECTOR_SLUGS } from "@/content/sectors";
import { VILLES_INDEXEES_SLUGS } from "@/content/villes/villes-indexees";

export type RouteAvecInfographies = {
  /** Chemin FR ; un segment `[param]` désigne une valeur dynamique. */
  motif: string;
  /** Fichier de la page, relatif à la racine du dépôt (le test S-3 lit ce fichier). */
  fichierPage: string;
  /** Valeurs permises du paramètre ; absent = tout slug `[a-z0-9-]+`. */
  valeurs?: Readonly<Record<string, readonly string[]>>;
};

const APP = "src/app/[locale]";

export const ROUTES_AVEC_INFOGRAPHIES: readonly RouteAvecInfographies[] = [
  { motif: "/fr/secteurs", fichierPage: `${APP}/secteurs/page.tsx` },
  {
    motif: "/fr/secteurs/[secteur]",
    fichierPage: `${APP}/secteurs/[secteur]/page.tsx`,
    valeurs: { secteur: CLIENT_SECTOR_SLUGS },
  },
  { motif: "/fr/formations/secteurs", fichierPage: `${APP}/formations/secteurs/page.tsx` },
  { motif: "/fr/blog/[slug]", fichierPage: `${APP}/blog/[slug]/page.tsx` },
  { motif: "/fr/implementation", fichierPage: `${APP}/implementation/page.tsx` },
  ...(
    [
      "agents",
      "chatbot",
      "crm-erp",
      "documents",
      "ia-custom",
      "integrations",
      "no-code",
      "processus",
      "structuration",
    ] as const
  ).map((s) => ({
    motif: `/fr/implementation/${s}`,
    fichierPage: `${APP}/implementation/${s}/page.tsx`,
  })),
  {
    motif: "/fr/implementation/par-fonction",
    fichierPage: `${APP}/implementation/par-fonction/page.tsx`,
  },
  {
    motif: "/fr/implementation/par-fonction/[slug]",
    fichierPage: `${APP}/implementation/par-fonction/[slug]/page.tsx`,
    valeurs: { slug: AUTOMATISATION_SLUGS },
  },
  {
    motif: "/fr/sites-web-augmentes/chatbot-rag",
    fichierPage: `${APP}/sites-web-augmentes/chatbot-rag/page.tsx`,
  },
  {
    motif: "/fr/sites-web-augmentes/recherche-semantique",
    fichierPage: `${APP}/sites-web-augmentes/recherche-semantique/page.tsx`,
  },
  { motif: "/fr/roi", fichierPage: `${APP}/roi/page.tsx` },
  { motif: "/fr/a-propos", fichierPage: `${APP}/a-propos/page.tsx` },
  // Branche `slug === "williams"` de `equipe/[slug]` seulement, jamais une autre personne.
  {
    motif: "/fr/equipe/[slug]",
    fichierPage: `${APP}/equipe/[slug]/page.tsx`,
    valeurs: { slug: ["williams"] },
  },
  { motif: "/fr/journee-ia", fichierPage: `${APP}/journee-ia/page.tsx` },
  // ── Lot S-6 ──────────────────────────────────────────────────────────────────────────────
  { motif: "/fr/guides/[slug]", fichierPage: `${APP}/guides/[slug]/page.tsx` },
  { motif: "/fr/glossaire/[slug]", fichierPage: `${APP}/glossaire/[slug]/page.tsx` },
  // Villes : seulement celles dont la page est indexée (fiche locale qui passe la porte de
  // qualité) ; les autres restent en stub `noindex`, comme aujourd'hui. Grenoble (ville
  // d'origine) en fait partie : c'est la seule page où son nom est permis (`CHEMINS_GRENOBLE_AUTORISES`).
  // Pas de `/fr/secteurs/[secteur]/[activite]` : ces 50 pages sont en 301 vers le pilier
  // (next.config.ts, 2026-12-02), un chemin listé n'y serait jamais affiché.
  {
    motif: "/fr/implantations/[region]/[ville]",
    fichierPage: `${APP}/implantations/[region]/[ville]/page.tsx`,
    valeurs: { ville: VILLES_INDEXEES_SLUGS },
  },
];

const RE_SEGMENT_LIBRE = /^[a-z0-9-]+$/;

function correspond(route: RouteAvecInfographies, chemin: string): boolean {
  const a = route.motif.split("/");
  const b = chemin.split("/");
  if (a.length !== b.length) return false;
  return a.every((seg, i) => {
    const valeur = b[i];
    if (valeur === undefined) return false;
    const m = /^\[(\w+)\]$/.exec(seg);
    if (!m) return seg === valeur;
    const permises = m[1] ? route.valeurs?.[m[1]] : undefined;
    return permises ? permises.includes(valeur) : RE_SEGMENT_LIBRE.test(valeur);
  });
}

/** Vrai si `chemin` (FR, sans paramètres ni `/` final) est dans la liste fermée. */
export function estRouteAvecInfographies(chemin: string): boolean {
  return ROUTES_AVEC_INFOGRAPHIES.some((r) => correspond(r, chemin));
}
