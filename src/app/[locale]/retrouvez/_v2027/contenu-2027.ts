/**
 * « Retrouvez Axion-IA.com » v2027 : textes repris de la maquette (52-retrouvez/maquette-retrouvez.html) et de la
 * FICHE-SEO. Espaces insécables posés avant « : ». Nom de marque : « Axion-IA.com » partout.
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import type { PageRefonte } from "@/lib/refonte/pages";

import { FICHES } from "./donnees";

export const CHEMIN = "/retrouvez";
/**
 * Clé d'interrupteur PROPOSÉE : `retrouvez` n'existe pas encore dans `REFONTE.pages` (le fichier est réservé).
 * Tant qu'elle est absente, `pageNouvelle` lit `undefined` : la page est fermée (404) au public et visible en aperçu
 * admin, en `noindex`. À l'allumage : ajouter `retrouvez: "ancienne"` dans `pages.ts`, puis le passer à « nouvelle ».
 */
export const CLE = "retrouvez" as PageRefonte;
export const TITRE_META = "Retrouvez Axion-IA.com : fiches et réseaux · Axion-IA.com";
export const DESCRIPTION_META =
  "Retrouvez Axion-IA.com : nos fiches dans les annuaires, nos réseaux sociaux et les outils d’IA avec lesquels nous travaillons, sous le nom Axion-IA.com.";
export const DATE_MAJ_ISO = "2026-12-22";
export const DATE_MAJ_LISIBLE = "22 décembre 2026";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Retrouvez Axion-IA.com", href: CHEMIN },
] as const;

export const H1: TexteAccent = { accent: "Retrouvez", apres: " Axion-IA.com" };
export const PASTILLE = "Annuaires\u00a0· réseaux\u00a0· outils d’IA";
/** La seule ligne d'appui du premier écran. */
export const APPUI = "Le même nom, la même adresse, partout où vous nous cherchez.";
export const TITRE_EN_BREF = "En bref";
export const EN_BREF =
  "Axion-IA.com transforme les entreprises, associations et collectivités, partout en France : marges, chiffre d’affaires, productivité. L’IA et les automatisations en sont les moyens. Cette page réunit nos fiches dans les annuaires, nos réseaux et les outils d’IA avec lesquels nous travaillons.";
/** Étiquettes posées autour du dessin du premier écran (les quatre familles de la page). */
export const ETIQUETTES_VISUEL = ["Annuaires", "Réseaux", "Parution", "Outils d’IA"] as const;
export const BOUTON_HERO = "Voir où nous trouver";

export const OU: {
  titre: TexteAccent;
  groupes: Record<"annuaires" | "parutions" | "reseaux", string>;
} = {
  titre: { avant: "Où nous ", accent: "trouver" },
  groupes: { annuaires: "Annuaires et fiches", parutions: "Parution", reseaux: "Réseaux" },
};
export const LIBELLE_LIEN = {
  annuaires: "Voir la fiche",
  parutions: "Lire l’article",
  reseaux: "Voir la page",
} as const;
export const STATUT = { "en-ligne": "En ligne", bientot: "Bientôt" } as const;

export const TECH: { titre: TexteAccent; mention: string } = {
  titre: { avant: "Les technologies avec lesquelles nous ", accent: "travaillons" },
  mention:
    "Marques citées à titre d’information : ces sociétés n’ont ni parrainé ni validé Axion-IA.com.",
};

export const CODES_TXT: { titre: TexteAccent; intro: string; apres: string } = {
  titre: { avant: "Codes demandés par les ", accent: "annuaires" },
  intro: "Lien demandé par un annuaire, sans « nofollow ».",
  apres: "Lien activé dès la validation de la fiche.",
};

const ANNUAIRES_EN_LIGNE = FICHES.filter((f) => f.groupe === "annuaires" && f.statut === "en-ligne")
  .map((f) => f.nom)
  .join(", ")
  .replace(/, ([^,]*)$/, " ou $1");

export const FAQ: ReadonlyArray<QuestionFaq> = [
  {
    q: "Où trouver Axion-IA.com en ligne\u00a0?",
    r: `Axion-IA.com se retrouve sur axion-ia.com, dans des annuaires comme ${ANNUAIRES_EN_LIGNE}, et sur LinkedIn, Facebook et Pinterest. Chaque fiche a sa carte sur cette page. Une carte affiche « En ligne » dès que son lien est vérifié, sinon « Bientôt ».`,
  },
  {
    q: "Pourquoi une page qui liste ces fiches\u00a0?",
    r: "Elle montre qu’Axion-IA.com garde le même nom, la même adresse et les mêmes réseaux partout. Lecteurs, Google et assistants comme Claude ou ChatGPT peuvent ainsi recouper l’information. Les mentions légales donnent l’identité complète.",
  },
  {
    q: "Avec quels outils d’IA travaillez-vous\u00a0?",
    r: "Axion-IA.com travaille avec Claude, ChatGPT, Voyage AI et GitHub. Cette liste ne cite que les outils réellement utilisés par l’équipe, jamais des marques simplement admirées. Ces éditeurs n’ont ni parrainé ni validé Axion-IA.com, et leurs marques restent la propriété de leurs titulaires.",
  },
  {
    q: "Pourquoi des fiches marquées « Bientôt »\u00a0?",
    r: "Une fiche est marquée « Bientôt » quand l’annuaire n’a pas encore validé notre inscription, comme Gralon ou Répertoire Formations, ou quand son adresse reste à vérifier. Axion-IA.com n’affiche aucun lien non vérifié\u00a0: la carte passe en « En ligne » dès que son lien a été vérifié.",
  },
];
export const TITRE_FAQ: TexteAccent = { avant: "Questions sur nos fiches ", accent: "en ligne" };

export const FIN = {
  titre: { avant: "Des gains à ", accent: "identifier" } as TexteAccent,
  texte: "Un spécialiste de l’équipe Axion-IA.com vous répond.",
  bouton: "Réserver un appel",
  href: "/fr/appel",
  micro: "Un échange, en visio ou par téléphone, sans engagement.",
  contact: { libelle: "Nous écrire", href: "/fr/contact" },
};
