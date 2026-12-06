/**
 * Les sections de la page publique d'un collaborateur, dans l'ORDRE de la page.
 * Source unique : lue par le gabarit de page, la console, l'amélioration des textes et l'aperçu.
 * Module PUR : aucun import serveur. Les `{…}` des titres sont remplis par le gabarit.
 */
import type { SectionPage } from "./donnees/questionnaires";

export type { SectionPage };

export interface SectionPageDef {
  readonly id: SectionPage;
  readonly titre: string;
  readonly questions: readonly string[];
  readonly ameliorable: boolean;
  readonly questionsNonAmeliorables?: readonly string[];
}

export const SECTIONS_PAGE: readonly SectionPageDef[] = [
  {
    id: "intitule",
    titre: "{Prénom}, {collaboratrice|collaborateur} du réseau Axion-IA.com à {Lieu}",
    questions: ["intitule"],
    ameliorable: true,
  },
  {
    id: "presentation",
    titre: "Qui est {Prénom} ?",
    questions: ["presentation", "langues", "reseaux"],
    ameliorable: true,
    questionsNonAmeliorables: ["langues", "reseaux"],
  },
  {
    id: "parcours",
    titre: "Le parcours de {Prénom}",
    questions: [
      "etape_1_periode",
      "etape_1_texte",
      "etape_2_periode",
      "etape_2_texte",
      "etape_3_periode",
      "etape_3_texte",
      "etape_4_periode",
      "etape_4_texte",
    ],
    ameliorable: true,
    questionsNonAmeliorables: [
      "etape_1_periode",
      "etape_2_periode",
      "etape_3_periode",
      "etape_4_periode",
    ],
  },
  {
    id: "secteurs",
    titre: "Les secteurs que {Prénom} connaît",
    questions: [
      "secteur_1_nom",
      "secteur_1_phrase",
      "secteur_2_nom",
      "secteur_2_phrase",
      "secteur_3_nom",
      "secteur_3_phrase",
    ],
    ameliorable: true,
    questionsNonAmeliorables: ["secteur_1_nom", "secteur_2_nom", "secteur_3_nom"],
  },
  {
    id: "chemin_ia",
    titre: "Comment {Prénom} est {venue|venu} à l'IA",
    questions: ["chemin_ia"],
    ameliorable: true,
  },
  {
    id: "pourquoi_axion",
    titre: "Pourquoi {Prénom} a choisi de travailler avec Axion-IA.com",
    questions: ["pourquoi_axion"],
    ameliorable: true,
  },
  {
    id: "zone",
    titre: "Où {Prénom} intervient habituellement",
    questions: ["zone"],
    ameliorable: true,
  },
  {
    id: "region_aime",
    titre: "Ce que {Prénom} aime dans sa région",
    questions: ["region_aime"],
    ameliorable: true,
  },
  {
    id: "terrain",
    titre: "Ce que {Prénom} entend sur le terrain",
    questions: ["terrain_phrase", "terrain_temps_perdu", "terrain_comprendre"],
    ameliorable: false,
  },
];

/** Les questions dont le texte peut être amélioré : sections améliorables, moins les exclues. */
export function questionsAmeliorables(): string[] {
  return SECTIONS_PAGE.filter((s) => s.ameliorable).flatMap((s) =>
    s.questions.filter((id) => !(s.questionsNonAmeliorables ?? []).includes(id)),
  );
}

/**
 * Titre d'une section, `{Prénom}` et les variantes `{féminin|masculin}` remplis.
 * Accord « f » : première variante ; « m » ou « n » : seconde.
 */
export function titreDeSection(
  id: SectionPage,
  prenom: string,
  accord: "f" | "m" | "n",
  lieu = "",
): string {
  const def = SECTIONS_PAGE.find((s) => s.id === id);
  if (!def) return "";
  return def.titre
    .replace(/\{Prénom\}/g, prenom)
    .replace(/\{Lieu\}/g, lieu)
    .replace(/\{([^{}|]+)\|([^{}|]+)\}/g, (_m, f: string, m: string) => (accord === "f" ? f : m));
}
