/**
 * Les mots des visuels et des textes à publier de « Mes outils » quand le seul moteur est allumé. Règles :
 * le gain d'abord, comme un but et jamais un résultat acquis ; l'IA est un moyen ; aucun prix, aucun chiffre,
 * aucune promesse de gain personnel. La mention « Collaborateur / Collaboratrice Axion-IA.com » vient de
 * `mention` (contrat, art. 22 bis).
 */
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";

import { mention, type Accord } from "../outils-communication";
import { SOUS_MON_STATUT } from "../textes-communs/statut";

export interface ThemeOutil {
  readonly cle: string;
  readonly libelle: string;
  readonly surtitre: string;
  /** Deux lignes : la première en ivoire, la seconde en couleur. */
  readonly titre: readonly [string, string];
  readonly sousTitre: string;
}

export const THEMES_OUTILS: readonly ThemeOutil[] = [
  {
    cle: "general",
    libelle: "Général",
    surtitre: "La transformation des entreprises",
    titre: ["Vous travaillez plus.", "Et que gardez-vous ?"],
    sousTitre:
      "L'objectif : de meilleures marges et plus de chiffre d'affaires. L'IA et les automatisations sont les moyens.",
  },
  {
    cle: "journee-ia",
    libelle: "Journée IA",
    surtitre: "La Journée IA",
    titre: ["Une journée pour voir", "toute votre entreprise"],
    sousTitre:
      "Un audit le matin, une formation l'après-midi : ce qui freine, ce qui coûte, ce qui peut rapporter plus.",
  },
  {
    cle: "audit",
    libelle: "Audit",
    surtitre: "Audit IA approfondi",
    titre: ["Où part votre marge,", "et que changer d'abord ?"],
    sousTitre: "Une vue complète de votre entreprise et un plan d'action écrit. Parlons-en.",
  },
  {
    cle: "formations",
    libelle: "Formations",
    surtitre: "Formations IA en entreprise",
    titre: ["Plus de commandes,", "avec votre équipe"],
    sousTitre:
      "Des formations construites sur vos propres dossiers, pour absorber plus d'activité.",
  },
  {
    cle: "mise-en-place",
    libelle: "Mise en place",
    surtitre: "Automatisations et mise en place",
    titre: ["Des clients qui paient", "à la bonne date"],
    sousTitre:
      "Relances prêtes, demandes suivies : des outils réglés sur votre façon de travailler. Vous validez.",
  },
  {
    cle: "accompagnement",
    libelle: "Dirigeant",
    surtitre: "Accompagnement du dirigeant",
    titre: ["Décider quoi changer,", "et dans quel ordre"],
    sousTitre: "Un accompagnement sur vos propres chiffres et vos propres sujets. Parlons-en.",
  },
];

/** La story (format vertical) reprend le premier thème. */
export const CLE_STORY = "story";
export const CLE_LOGO = "logo";

export const bioGuide = (a: Accord) => `${mention(a)}. ${SLOGAN_AXION_COURT} Écrivez-moi.`;

/** Le titre LinkedIn du Guide de conviction : la même phrase dans « Mes outils » et « Mon kit réseaux ». */
export const titreLinkedinAvec = (laMention: string) =>
  `${laMention} | Transformer les entreprises : marges, chiffre d'affaires, productivité`;

export const titreLinkedinGuide = (a: Accord) => titreLinkedinAvec(mention(a));

export const publicationsGuide = (
  a: Accord,
): readonly { cle: string; libelle: string; texte: string }[] => {
  const presentation = `${mention(a)}, ${SOUS_MON_STATUT}.`;
  return [
    {
      cle: "travaille-plus",
      libelle: "Travailler plus, garder plus",
      texte:
        "Vous travaillez davantage, vous recrutez, et à la fin du mois vous ne gagnez pas plus ?\n\n" +
        `Axion-IA.com transforme les entreprises à partir de leurs comptes et de leur fonctionnement réel. ${SLOGAN_AXION_COURT}\n\n` +
        `${presentation} Écrivez-moi, je vous mets en relation.`,
    },
    {
      cle: "journee-ia",
      libelle: "La Journée IA",
      texte:
        "La Journée IA : un audit le matin, une formation l'après-midi, dans vos locaux. " +
        "Vous voyez ce qui freine votre entreprise, ce qu'elle dépense de trop et ce qui peut rapporter plus.\n\n" +
        `${presentation} Si le sujet vous parle, écrivez-moi.`,
    },
    {
      cle: "tresorerie",
      libelle: "Clients qui paient tard",
      texte:
        "Des clients qui paient tard, des relances qui attendent le soir ? On peut reprendre tout le chemin, " +
        "du devis à l'encaissement. Les relances sont prêtes à la bonne date ; vous validez.\n\n" +
        `${presentation} Écrivez-moi.`,
    },
  ];
};

/** Tous les textes, pour la garde de vocabulaire. */
export function textesGuide(): readonly string[] {
  const parAccord = (a: Accord) => [
    bioGuide(a),
    titreLinkedinGuide(a),
    ...publicationsGuide(a).map((t) => t.texte),
  ];
  return [
    ...THEMES_OUTILS.flatMap((t) => [t.surtitre, ...t.titre, t.sousTitre]),
    ...parAccord("m"),
    ...parAccord("f"),
  ];
}
