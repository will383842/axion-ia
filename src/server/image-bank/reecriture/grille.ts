// G9-11, plan §8 : la grille de perfection. Note maximale exigée.
//
// `controles` dit QUI juge chaque critère : « script » (controles-fiche.ts,
// unicite.ts), un agent, la page en ligne (après application), ou personne
// (information). `noterFiche` donne la note maximale ; la chaîne (chaine.mjs) valide
// une fiche sans reproche BLOQUANT. Un avis manquant compte comme un échec bloquant.

import type { Manquement } from "./controles-fiche";

export type Agent = "fidelite" | "seo" | "comprehension";
export type Controle = "script" | Agent | "page" | "information";

export interface Critere {
  numero: number;
  libelle: string;
  bloquant: boolean;
  controles: ReadonlyArray<Controle>;
  sources: ReadonlyArray<keyof typeof SOURCES>;
}

export const SOURCES = {
  IMG: "https://developers.google.com/search/docs/appearance/google-images",
  LIC: "https://developers.google.com/search/docs/appearance/structured-data/image-license-metadata",
  AIF: "https://developers.google.com/search/docs/appearance/ai-features",
  AIO: "https://developers.google.com/search/docs/fundamentals/ai-optimization-guide",
  FAQ: "https://developers.google.com/search/docs/appearance/structured-data/faqpage",
  HOR: "https://www.supersummary.com/100m-offers/key-takeaways/",
  QVEMA:
    "https://www.futura-sciences.com/formation/actualites/emploi-narcissiques-humbles-ce-veut-etre-associe-revele-entrepreneurs-reussissent-123220/",
  DIRECTION: "règles de fer et décisions de la direction",
} as const;

function c(
  numero: number,
  libelle: string,
  controles: ReadonlyArray<Controle>,
  sources: Critere["sources"],
  bloquant = false,
): Critere {
  return { numero, libelle, controles, sources, bloquant };
}

const B = true;

export const GRILLE: ReadonlyArray<Critere> = [
  c(1, "Aucun prix, montant, pourcentage ni chiffre de résultat", ["script"], ["DIRECTION"], B),
  c(
    2,
    "Aucun résultat promis ; ni garantie, ni superlatif, ni classement, ni urgence ou rareté",
    ["script", "fidelite"],
    ["DIRECTION"],
    B,
  ),
  c(
    3,
    "Aucune mention du procédé de création de l'image",
    ["script", "fidelite"],
    ["DIRECTION"],
    B,
  ),
  c(
    4,
    "Entreprise française avec collaborateurs ; ni « cabinet », ni freelance, ni effectif",
    ["script", "fidelite"],
    ["DIRECTION"],
    B,
  ),
  c(5, "Grenoble sur sa seule fiche ; pas de frais de déplacement", ["script"], ["DIRECTION"], B),
  c(6, "Aucun client nommé, aucun témoignage", ["script", "fidelite"], ["DIRECTION"], B),
  c(7, "Les interdits de la galerie passent sur chaque champ", ["script"], ["DIRECTION"], B),
  c(8, "Chaque élément décrit est visible ; rien d'inventé", ["fidelite"], ["AIO"], B),
  c(
    9,
    "Alt : ce qu'on voit, 30 à 125 caractères, sans bourrage",
    ["script", "fidelite"],
    ["IMG"],
    B,
  ),
  c(10, "Le texte lu dans l'image n'est pas transformé en promesse", ["fidelite"], ["DIRECTION"]),
  c(11, "Titre unique, 60 caractères au plus, sans préfixe de marque", ["script"], ["IMG"], B),
  c(
    12,
    "Méta de 140 à 160 caractères, qui cite un élément visible de l'image",
    ["script", "seo"],
    ["IMG"],
    B,
  ),
  c(
    13,
    "Légende : ce que l'image apporte au lecteur, sans redire l'alt",
    ["script", "seo"],
    ["IMG"],
  ),
  c(14, "Description sur le sujet de l'image", ["script", "seo"], ["IMG"]),
  c(15, "Un seul H1 ; H2 puis H3 sans saut", ["page"], ["AIO"]),
  c(16, "Image avec src, srcset, dimensions, AVIF ou WebP", ["page"], ["IMG"]),
  c(17, "Image principale déclarée, jamais le logo", ["page"], ["IMG"]),
  c(18, "ImageObject complet (licence, auteur, crédit, mention de droits)", ["page"], ["LIC"]),
  c(19, "Sitemap images : chaque fiche indexable, aucune fiche noindex", ["page"], ["IMG"]),
  c(
    20,
    "Canonical sans paramètre ; aucun hreflang vers une redirection",
    ["page"],
    ["IMG", "DIRECTION"],
  ),
  c(21, "Fil d'Ariane visible identique au BreadcrumbList", ["page"], ["IMG"]),
  c(
    22,
    "Le résumé (aiSummary), affiché sous le titre, répond en une ou deux phrases",
    ["script", "seo"],
    ["AIO"],
  ),
  c(23, "Contenu propre et utile, pas de pages en masse", ["script", "seo"], ["AIO"], B),
  c(24, "FAQ de 2 à 4 vraies questions, réponses de 50 mots au plus", ["script", "seo"], ["AIO"]),
  c(25, "FAQPage identique à la FAQ visible", ["page"], ["FAQ"]),
  c(26, "Date de mise à jour visible et exacte", ["page"], ["AIO"]),
  c(27, "llms.txt est ignoré par Google : rien de propre à ce chantier", ["information"], ["AIO"]),
  c(28, "Zéro jargon non traduit", ["script"], ["DIRECTION"], B),
  c(
    29,
    "La dirigeante d'une boulangerie reformule le bénéfice",
    ["comprehension"],
    ["DIRECTION"],
    B,
  ),
  c(30, "Ouverture d'identification propre à la fiche", ["script", "comprehension"], ["DIRECTION"]),
  c(31, "Bénéfice avant le mot IA ; ton positif et humble", ["comprehension"], ["HOR", "QVEMA"]),
  c(32, "Prochaine étape humaine, jamais d'agenda en ligne", ["script"], ["DIRECTION"]),
  c(
    33,
    "Seuils d'unicité ; première phrase et questions uniques",
    ["script"],
    ["AIO", "DIRECTION"],
    B,
  ),
  c(34, "Angle et secteur d'exemple propres à la fiche", ["script"], ["DIRECTION"]),
  c(35, "Liens internes en liste blanche : service, contact, ville indexée", ["script"], ["AIF"]),
  c(36, "Reprise par les moteurs à IA : à tester, relevé mensuel", ["information"], ["DIRECTION"]),
];

/** Les critères qui portent sur l'image : leurs agents doivent la voir. */
export const CRITERES_SUR_IMAGE: ReadonlyArray<number> = [8, 9, 10, 12, 14];

const AGENTS: ReadonlyArray<Controle> = ["fidelite", "seo", "comprehension"];

export interface Evaluation {
  /** Les manquements de `controlerFiche` ET de `controlerUnicite`. */
  manquements: ReadonlyArray<Manquement>;
  /** L'unicité a-t-elle été mesurée contre le lot ? Sinon le critère 33 échoue. */
  uniciteMesuree: boolean;
  avis: Partial<Record<Agent, Readonly<Record<number, boolean>>>>;
}

export interface Note {
  validee: boolean;
  rates: number[];
}

/** Note d'une fiche, avant application (les critères « page » se vérifient en ligne). */
export function noterFiche({ manquements, uniciteMesuree, avis }: Evaluation): Note {
  const refusesParScript = new Set(manquements.map((m) => m.critere));
  if (!uniciteMesuree) refusesParScript.add(33);

  const rates = GRILLE.filter((critere) =>
    critere.controles.some((controle) => {
      if (controle === "script") return refusesParScript.has(critere.numero);
      if (!AGENTS.includes(controle)) return false;
      return avis[controle as Agent]?.[critere.numero] !== true;
    }),
  ).map((critere) => critere.numero);

  return { validee: rates.length === 0, rates };
}
