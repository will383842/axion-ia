/**
 * Plan du site v2027 : contenu, repris mot pour mot de la maquette (33-methodo-transparence/maquette-plan-du-site.html)
 * et de la FICHE-SEO. Liens : pages existantes seulement (garde dans les tests). Espaces insécables (U+00A0 / U+202F)
 * posés comme dans la maquette, dans le texte visible ET dans le JSON-LD.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { catalogueOuvert } from "@/lib/refonte/catalogue-ouvert";
import { REFONTE } from "@/lib/refonte/pages";

import { PAGES_POUR } from "../../pour/[public]/_v2027/contenu-2027";
import { clePourOuNull } from "../../pour/[public]/cles";
import {
  CAS_USAGE,
  CHEMIN_HUB as CHEMIN_CAS_USAGE,
  NOM_HUB as NOM_HUB_CAS_USAGE,
} from "../../ce-que-l-ia-fait/_v2027/donnees";

export const CHEMIN = "/plan-du-site";
export const TITRE_META = "Plan du site : les pages principales · Axion-IA.com";
export const DESCRIPTION_META =
  "Plan du site d’Axion-IA.com : les pages principales par thème, prestations, ressources, qui nous sommes, informations légales. Trouvez la bonne page.";
export const DATE_MAJ_ISO = "2027-01-01";
export const DATE_MAJ_LISIBLE = "1er janvier 2027";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Plan du site", href: CHEMIN },
] as const;

export const H1: TexteAccent = {
  avant: "Plan du site\u00a0: les pages principales, ",
  accent: "rangées",
};
export const EN_BREF =
  "Voici les pages principales d’Axion-IA.com, rangées par rubrique : prestations, ressources, qui nous sommes, espaces connectés et informations légales. Cherchez une page par son nom ou parcourez les rubriques du site, que vous soyez client ou visiteur.".replace(
    / :/g,
    "\u00a0:",
  );

export type NomIcone = "tag" | "users" | "book" | "compass" | "lock" | "mail" | "scale";

export interface LienPlan {
  href: string;
  nom: string;
  sous?: string;
  /** Faux = visible dans la page mais hors `ItemList` (page d'accès, réglage ou recherche : non indexable). */
  indexable?: boolean;
}
export interface Rubrique {
  nom: string;
  icone: NomIcone;
  liens: ReadonlyArray<LienPlan>;
}

/** Les pages « L'IA pour <public> » : listées seulement si leur clé est à « nouvelle » (éteinte, la page répond 404). */
const LIENS_POUR: ReadonlyArray<LienPlan> = PAGES_POUR.filter((p) => {
  const cle = clePourOuNull(p.slug);
  return cle !== null && (REFONTE.pages[cle] as string) === "nouvelle";
}).map((p) => ({ href: `/fr/pour/${p.slug}`, nom: p.pastille }));

/** « Ce que l'IA fait pour vous » : le hub et les cas, chacun seulement si sa clé vaut « nouvelle » (éteinte, 404). */
const LIENS_CAS_USAGE: ReadonlyArray<LienPlan> = [
  ...((REFONTE.pages["cas-usage-hub"] as string) === "nouvelle"
    ? [{ href: `/fr${CHEMIN_CAS_USAGE}`, nom: NOM_HUB_CAS_USAGE }]
    : []),
  ...((REFONTE.pages["cas-usage"] as string) === "nouvelle"
    ? CAS_USAGE.map((c) => ({ href: `/fr${CHEMIN_CAS_USAGE}/${c.slug}`, nom: c.nom }))
    : []),
];

export const RUBRIQUES: ReadonlyArray<Rubrique> = [
  {
    nom: "Prestations",
    icone: "tag",
    liens: [
      { href: "/fr/journee-ia", nom: "La Journée IA" },
      { href: "/fr/audit", nom: "Audit IA" },
      { href: "/fr/prix-audit-ia", nom: "Le prix d’un audit IA" },
      { href: "/fr/formations", nom: "Formations IA" },
      { href: "/fr/implementation", nom: "Mise en place de l’IA" },
      { href: "/fr/un-a-un", nom: "Coaching IA" },
      { href: "/fr/sites-web-augmentes", nom: "Sites web IA" },
      { href: "/fr/tarifs", nom: "Tarifs" },
      ...(catalogueOuvert() ? [{ href: "/fr/catalogue", nom: "Catalogue 2027" }] : []),
      ...LIENS_POUR,
      ...LIENS_CAS_USAGE,
    ],
  },
  {
    nom: "Qui sommes-nous",
    icone: "users",
    liens: [
      { href: "/fr/a-propos", nom: "À propos" },
      { href: "/fr/equipe/williams", nom: "Williams Jullin, fondateur" },
      { href: "/fr/methodologie", nom: "Méthodologie" },
      { href: "/fr/presse", nom: "Presse" },
      { href: "/fr/charte-editoriale", nom: "Charte éditoriale" },
      { href: "/fr/transparence", nom: "Transparence IA" },
      { href: "/fr/corrections", nom: "Corrections" },
    ],
  },
  {
    nom: "Ressources",
    icone: "book",
    liens: [
      { href: "/fr/guide-ia", nom: "Guide IA entreprise" },
      { href: "/fr/roi", nom: "Simulateur de gains" },
      { href: "/fr/diagnostic", nom: "Test de maturité IA" },
      { href: "/fr/faq", nom: "Questions fréquentes" },
      { href: "/fr/faq/ai-act-2026", nom: "Former vos équipes à bien utiliser l’IA" },
      { href: "/fr/blog", nom: "Blog" },
      { href: "/fr/glossaire", nom: "Glossaire" },
      { href: "/fr/comparaisons", nom: "Comparatifs" },
      { href: "/fr/observatoire-ia", nom: "Observatoire IA" },
      { href: "/fr/galerie", nom: "Banque d’images" },
      { href: "/fr/affiches-ia", nom: "Affiches et flyers" },
      { href: "/fr/ressources", nom: "Toutes les ressources" },
    ],
  },
  {
    nom: "Nous rejoindre",
    icone: "compass",
    liens: [
      { href: "/fr/devenir-commercial-ia", nom: "Devenir collaborateur Axion-IA.com" },
      { href: "/fr/carrieres", nom: "Nos offres d’emploi" },
    ],
  },
  {
    nom: "Espaces connectés",
    icone: "lock",
    liens: [
      {
        href: "/fr/espace-formateur",
        nom: "Espace formateur",
        sous: "Connexion pour les formateurs",
        indexable: false,
      },
      {
        href: "/apporteur/dossier/retrouver",
        nom: "Espace collaborateur",
        sous: "Connexion pour les collaborateurs Axion-IA.com",
        indexable: false,
      },
    ],
  },
  {
    nom: "Nous joindre",
    icone: "mail",
    liens: [
      { href: "/fr/appel", nom: "Réserver un appel" },
      { href: "/fr/contact", nom: "Nous écrire" },
      { href: "/fr/centre-aide", nom: "Centre d’aide" },
      { href: "/fr/recherche", nom: "Rechercher sur le site", indexable: false },
    ],
  },
  {
    nom: "Informations légales",
    icone: "scale",
    liens: [
      { href: "/fr/mentions-legales", nom: "Mentions légales" },
      { href: "/fr/conditions-generales", nom: "CGV" },
      { href: "/fr/politique-confidentialite", nom: "Confidentialité" },
      { href: "/fr/cookies", nom: "Cookies" },
      { href: "/fr/preferences-cookies", nom: "Gérer mes cookies", indexable: false },
      { href: "/fr/accessibilite", nom: "Accessibilité" },
      { href: "/fr/reclamations", nom: "Réclamations" },
      { href: "/fr/reglement-interieur", nom: "Règlement intérieur" },
      { href: "/fr/sous-processeurs", nom: "Sous-traitants" },
    ],
  },
];

export const NB_RUBRIQUES = RUBRIQUES.length;
export const NB_LIENS = RUBRIQUES.reduce((n, r) => n + r.liens.length, 0);

export const RECHERCHE = {
  action: "/fr/recherche",
  libelle: "Chercher une page",
  exemple: "Tarifs, glossaire…",
  bouton: "Chercher",
} as const;

export const TITRE_PLAN = "Toutes les rubriques du site";

export const HUBS = {
  titre: { avant: "Des milliers de pages, deux ", accent: "entrées" } satisfies TexteAccent,
  sous: "Les pages par secteur et par ville sont rangées dans deux rubriques.",
  cartes: [
    {
      href: "/fr/secteurs",
      nom: "L’IA par secteur",
      texte: "Un hub, une page par secteur",
      icone: "build",
    },
    {
      href: "/fr/implantations",
      nom: "Toutes nos régions",
      texte: "Un hub, une page par région et par ville",
      icone: "map",
    },
  ],
} as const;

export const MACHINE = {
  titre: "Pour les moteurs et les assistants d’IA",
  texte: "Le plan du site lisible par les machines.",
  href: "/sitemap-index.xml",
  libelle: "sitemap-index.xml",
} as const;

export const FIN = {
  titre: {
    avant: "Vous ne trouvez pas la ",
    accent: "page",
    apres: "\u202f?",
  } satisfies TexteAccent,
  texte: "L’équipe vous oriente vers la bonne page.",
  bouton: "Réserver un appel",
  href: "/fr/appel",
  micro: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  contact: { href: "/fr/contact", libelle: "Nous écrire" },
} as const;
