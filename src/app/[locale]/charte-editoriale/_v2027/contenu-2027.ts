/**
 * Charte éditoriale, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `33-methodo-transparence/maquette-charte-editoriale.html` + `FICHE-SEO.md` + `A-REPORTER-DANS-LE-CODE.md`
 * (dépôt des plans), reprise mot pour mot. Typographie de la maquette : U+202F avant ? ! ; ; U+00A0 avant : et » et après «.
 * Ce fichier ne lit PAS l'ancien `../page.tsx`.
 * Changé par rapport à la maquette : le repli « Voir les infos de la page » (la pastille est visible) ; `dateModified` du JSON-LD =
 * date de la mention de production (16/12/2026), la maquette portait 2026-12-19 dans le JSON-LD et 16 décembre dans la mention
 * (FICHE-SEO : les deux doivent être égales). Les icônes (cartes, trio, étapes) et le cachet sont du décor (`aria-hidden`).
 * ⚠️ Aucun délai de réponse ou de correction : volontairement ABSENT (décision de conformité du 17/12).
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const CLE_PAGE = "charte-editoriale" as const;
export const CHEMIN = "/charte-editoriale";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

// ── Métadonnées (FICHE-SEO) ─────────────────────────────────────────────────────────────────────────────────────────

export const TITRE_META = "Charte éditoriale : comment nous écrivons · Axion-IA.com";
export const DESCRIPTION_META =
  "Charte éditoriale d’Axion-IA.com : comment nous produisons, contrôlons et corrigeons nos contenus, nos sources et notre indépendance. Publique et datée.";

// ── Héros ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Charte éditoriale", href: CHEMIN },
] as const;

export const PUCE = "Publique · datée · sans contenu sponsorisé";

export const H1 = { avant: "Charte éditoriale : comment nous ", accent: "écrivons" } as const;

/** Phrase citable (GEO) : 30 à 45 mots. */
export const EN_BREF =
  "Cette charte publique d’Axion-IA.com dit comment nous rédigeons, contrôlons et datons les contenus du site. Elle précise nos sources et ce que nous refusons de faire : aucun contenu sponsorisé, aucune citation payée. Elle s’adresse aux dirigeants qui nous lisent.";

/** Barre commune aux trois pages de confiance (la page courante n'est pas un lien actif). */
export const TRIO = [
  { nom: "Charte éditoriale", href: "/fr/charte-editoriale", courant: true },
  { nom: "Transparence IA", href: "/fr/transparence", courant: false },
  { nom: "Corrections", href: "/fr/corrections", courant: false },
] as const;

export const ALT_SCEAU =
  "La charte éditoriale : une feuille avec trois règles cochées, un panneau « euro » barré pour dire aucun contenu sponsorisé, et un sceau entouré d’une flèche qui se renouvelle.";

/** Cachet jaune du héros (décor, maquette). */
export const CACHET = { haut: "Charte", bas: "publique" } as const;

// ── Sections ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const MISSION = {
  titre: { avant: "Notre ", accent: "mission", apres: " éditoriale" },
  cartes: [
    { titre: "Pour qui", texte: "Dirigeants d’entreprises, d’associations et de collectivités." },
    { titre: "Pour quoi", texte: "Décider sur l’IA : audit, formation, mise en place." },
    { titre: "Utile et vérifié", texte: "Des informations vérifiées, sans appât à clics." },
  ],
} as const;

export const PRODUCTION = {
  titre: { avant: "De l’idée à la page ", accent: "publiée" },
  etiquette: "Les 5 étapes de production d’un contenu",
  etapes: [
    "Le brief fixe le public visé.",
    "La recherche part de sources datées.",
    "Le fondateur répond de chaque rédaction.",
    "Des contrôles bloquent toute publication fautive.",
    "La page est datée, puis revérifiée.",
  ],
} as const;

export const SOURCES = {
  titre: { avant: "Les sources que nous ", accent: "citons" },
  lignes: [
    { titre: "Textes officiels", texte: "Légifrance, règlement européen sur l’IA, RGPD, CNIL." },
    {
      titre: "Statistiques publiques",
      texte: "Chiffres de l’INSEE et d’Eurostat, avec leur date.",
    },
    { titre: "Recherche", texte: "Des publications académiques, citées avec auteur et date." },
    {
      titre: "Presse spécialisée",
      texte: "La presse économique, pour l’actualité des entreprises.",
    },
  ],
} as const;

export const INDEPENDANCE = {
  titre: { avant: "Notre indépendance ", accent: "éditoriale" },
  lignes: [
    "Chaque contenu est écrit pour vous, jamais pour un éditeur ou un annonceur.",
    "Les outils cités le sont pour leurs résultats, sans paiement.",
    "Tout lien commercial est déclaré dans l’article.",
  ],
} as const;

export const SIGNATURE = {
  titre: { avant: "Qui ", accent: "répond", apres: " des contenus" },
  texte:
    "L’équipe Axion-IA.com rédige les contenus du site avec l’aide d’une IA, sous la responsabilité de Williams Jullin, fondateur.",
  alt: "Portrait de Williams Jullin, fondateur d’Axion-IA.com",
  point: "Une personne relit si un contrôle bloque, ou sur signalement.",
  etiquette: "Ce que recouvre la signature",
} as const;

export const DATEE = {
  titre: { avant: "Une charte ", accent: "datée" },
  texte: "Chaque article affiche « Publié le » et « Mis à jour le ».",
} as const;

// ── Questions (texte visible = FAQPage) ─────────────────────────────────────────────────────────────────────────────

export const TITRE_FAQ = "Questions sur la charte";

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Vos contenus sont-ils écrits par une IA ?",
    r: "Les contenus du site sont rédigés par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams Jullin, fondateur. Des contrôles précèdent la publication. Une personne relit quand un contrôle bloque, et sur signalement. Détail sur la page Transparence IA.",
  },
  {
    q: "Comment signaler une erreur dans un contenu ?",
    r: "Vous signalez une erreur par la page Corrections : nous accusons réception, vérifions, corrigeons et datons la correction sur la page concernée. Indiquez l’adresse de la page, la phrase ou le chiffre en cause, et une source vérifiable. Vous recevez une confirmation écrite de la prise en compte.",
  },
  {
    q: "Publiez-vous des contenus sponsorisés ?",
    r: "Non, nous sommes indépendants sur le plan éditorial. Aucun contenu n’est sponsorisé et personne ne nous paie pour être cité. Nous choisissons les outils recommandés sur des critères de fonctionnement. Tout lien commercial est déclaré dans l’article concerné, comme l’exige cette charte éditoriale.",
  },
  {
    q: "Quelles sources utilisez-vous ?",
    r: "Nos sources sont des textes officiels (Légifrance, règlement européen sur l’IA, RGPD) et des statistiques publiques (INSEE, Eurostat). Nous ajoutons des publications académiques et la presse économique spécialisée. Chaque citation est datée et reliée à sa source, afin que vous puissiez la vérifier vous-même.",
  },
];

// ── Dernier écran ───────────────────────────────────────────────────────────────────────────────────────────────────

export const FIN = {
  titre: { avant: "Du temps rendu à vos équipes ? ", accent: "Parlons-en." },
  contact: { href: "/fr/contact", libelle: "Nous écrire" },
} as const;
