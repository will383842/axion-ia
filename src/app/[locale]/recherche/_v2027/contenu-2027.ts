import type { NomIcone } from "../../contact/_v2027/icones";

/**
 * Contenu de « Recherche » v2027 (FICHE-SEO § 2). Page `noindex, follow`, hors sitemap, jamais de FAQ.
 * La requête saisie n'est jamais écrite dans le JSON-LD ni dans une métadonnée : elle ne vit que dans le corps rendu.
 */
export const CHEMIN = "/recherche";
export const TITRE_META = "Recherche : articles, villes, services IA · Axion-IA.com";
export const DESCRIPTION_META =
  "Cherchez sur Axion-IA.com : articles, villes, services et base de connaissances. Tapez un mot, une ville ou un métier, ou partez de nos pages principales.";
/** Longueur maximale d'une requête prise en compte (le reste est ignoré, jamais stocké). */
export const LONGUEUR_MAX_REQUETE = 100;

export const SURTITRE = "Rechercher sur Axion-IA.com";
export const H1 = { avant: "Que ", accent: "cherchez", apres: "-vous\u00a0?" } as const;
export const LIBELLE_CHAMP = "Mot-clé, ville ou métier";
export const PLACEHOLDER = "Ville, métier, mot";
export const SUGGESTIONS = [
  "Journée IA",
  "Formation IA",
  "Guide IA",
  "Tarifs",
  "Audit",
  "Lyon",
] as const;

export const TITRE_ENTREES = { avant: "Ou entrez ", accent: "par ici" } as const;
type Ic = NomIcone;
export interface Entree {
  href: string;
  titre: string;
  appui: string;
  icone: Ic;
}
export const ENTREES: ReadonlyArray<Entree> = [
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi",
    icone: "etincelle",
  },
  { href: "/fr/formations", titre: "Formations IA", appui: "Vos équipes formées", icone: "livre" },
  {
    href: "/fr/audit",
    titre: "Audit IA",
    appui: "Où l’IA vous fait gagner du temps",
    icone: "audit",
  },
  {
    href: "/fr/implementation",
    titre: "Mise en place de l’IA",
    appui: "Vos tâches automatisées, dans vos outils",
    icone: "engrenage",
  },
  {
    href: "/fr/tarifs",
    titre: "Tarifs",
    appui: "Ce qui est affiché, ce qui est sur devis",
    icone: "euro",
  },
  { href: "/fr/faq", titre: "Questions fréquentes", appui: "Les réponses courtes", icone: "aide" },
];
export const ENTREES_PLUS: ReadonlyArray<Entree> = [
  {
    href: "/fr/secteurs",
    titre: "L’IA par secteur",
    appui: "Ce qu’elle change dans votre métier",
    icone: "grille",
  },
  { href: "/fr/implantations", titre: "Nos régions", appui: "Partout en France", icone: "drapeau" },
  { href: "/fr/blog", titre: "Blog", appui: "Exemples et conseils", icone: "stylo" },
  {
    href: "/fr/glossaire",
    titre: "Glossaire",
    appui: "Les mots de l’IA, simplement",
    icone: "abc",
  },
  { href: "/fr/guide-ia", titre: "Guide IA entreprise", appui: "Par où commencer", icone: "livre" },
  {
    href: "/fr/faq/ai-act-2026",
    titre: "Former vos équipes",
    appui: "Bien utiliser l’IA",
    icone: "bouclier",
  },
];
export const PLUS = "Voir toutes les entrées";

export const AUCUN: ReadonlyArray<Entree> = [
  { href: "/fr/blog", titre: "Blog", appui: "Exemples et conseils", icone: "stylo" },
  { href: "/fr/faq", titre: "Questions fréquentes", appui: "Les réponses courtes", icone: "aide" },
  { href: "/fr/glossaire", titre: "Glossaire", appui: "Les mots de l’IA", icone: "abc" },
  {
    href: "/fr/centre-aide",
    titre: "Centre d’aide",
    appui: "Une question pratique",
    icone: "discussion",
  },
];

export const FINAL = {
  titre: { avant: "Pas trouvé\u00a0? ", accent: "Nous écrire." },
  appui: "Une personne de l’équipe vous répond.",
  bouton: "Nous écrire",
  contact: "/fr/contact",
  appel: { href: "/fr/appel", nom: "Vous préférez parler ? Réserver un appel" },
} as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Recherche", href: CHEMIN },
] as const;

export const GROUPES = {
  articles: "Articles",
  villes: "Villes",
  services: "Services",
  kb: "Base de connaissances",
} as const;

/** Type de fiche sans libellé propre : jamais l'identifiant technique de la base. */
export const TYPE_INCONNU = "Fiche";

/** Noms du menu 2027, là où le nom officiel du service porte de l'anglais (« Coaching IA 1-to-1 »). */
const NOMS_SERVICES: Readonly<Record<string, string>> = { "/un-a-un": "Coaching IA" };
export const nomService = (s: { href: string; name: string }): string =>
  NOMS_SERVICES[s.href] ?? s.name;

export const nombreResultats = (n: number): string => `${n} résultat${n > 1 ? "s" : ""} pour`;
