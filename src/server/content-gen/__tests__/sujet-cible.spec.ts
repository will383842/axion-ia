/**
 * Filtre de sujets hors cible (audit blog 24/10/2026).
 * Module pur : aucun mock nécessaire.
 */

import { describe, it, expect } from "vitest";
import { evaluerSujetCible } from "../sujet-cible";
import type { RaisonSujetEcarte } from "../sujet-cible";

const REFUSES: ReadonlyArray<readonly [string, RaisonSujetEcarte]> = [
  ["IA pour marque de luxe France", "luxe"],
  ["audit IA maison mode luxe", "luxe"],
  ["comment devenir formateur en intelligence artificielle", "devenir_formateur"],
  ["devenir consultant IA freelance", "devenir_formateur"],
  ["créer son organisme de formation IA", "devenir_formateur"],
  ["recette de tarte aux pommes maison", "sans_lien_ia"],
  ["audit IA pour ETI", "hors_public"],
  ["audit IA stratégique ETI", "hors_public"],
  ["faut-il un Chief AI Officer dans une ETI ?", "hors_public"],
  ["IA pour les entreprises de taille intermédiaire", "hors_public"],
  ["IA dans une entreprise de taille intermédiaire", "hors_public"],
  ["formation IA grande entreprise", "hors_public"],
  ["formation IA pour les grandes entreprises", "hors_public"],
  ["gouvernance IA dans un grand groupe", "hors_public"],
  ["IA pour grands groupes", "hors_public"],
  ["IA grands comptes", "hors_public"],
  ["vendre de l'IA à un grand compte", "hors_public"],
  ["automatisation IA pour les entreprises du CAC 40", "hors_public"],
  ["présenter un projet IA au COMEX", "hors_public"],
  // Écarté même sans lien avec l'IA : le plan 365 ignore la seule raison `sans_lien_ia`.
  ["stratégie des grands comptes", "hors_public"],
];

const ACCEPTES: ReadonlyArray<string> = [
  "formation IA pour les agents d'une collectivité",
  "audit IA pour TPE",
  "formation IA équipe commerce de proximité",
  "par où commencer avec ChatGPT dans ma PME ?",
  "automatiser ses devis avec l'IA quand on est artisan",
  "chatbot pour répondre aux clients d'un petit commerce",
  "conformité AI Act : que doit faire une PME ?",
  "quelles obligations AI Act 2026 pour les PME ?",
  "RAG sur la documentation interne d'une entreprise",
  "agence SEO AEO Nantes Pays de Loire",
  "implémenter schema.org JSON-LD site web PME",
  "gagner du temps sur la facturation grâce à l'automatisation",
  "formation IA pour TPE, PME et ETI",
  "audit IA dirigeant de PME Lyon",
  "n8n ou Zapier pour automatiser une petite entreprise ?",
  "formation IA Paris",
  // Le public visé est cité : la mention d'une grande organisation ne suffit pas à écarter.
  "comment une PME peut vendre à un grand compte avec l'IA",
  "répondre à un appel d'offres d'un grand groupe avec l'IA quand on est une PME",
  "IA réservée aux grandes entreprises : vrai ou faux pour une TPE",
  "IA : un artisan sous-traitant d'un grand groupe",
  "IA : commerçants face aux grandes entreprises",
  "IA : indépendants et grands comptes",
  "IA : associations et mécénat de grandes entreprises",
  "IA : fédérations et grands groupes",
  "IA : collectivités et entreprises du CAC 40",
  "IA : la mairie face à un grand groupe",
  "IA : administrations et grands comptes",
  "IA : petites et moyennes entreprises face aux grands groupes",
  "différence d'usage de l'IA entre petite et grande entreprise",
  "IA : micro-entreprise et grands comptes",
  "IA : professions libérales et grandes entreprises",
  "IA : un hôpital face à un grand groupe",
  "IA : secteur public et grands comptes",
  // « compte rendu » n'est pas un « grand compte ».
  "IA : résumer un grand compte rendu de réunion",
  // « eti » à l'intérieur d'un mot, et sigle GEO.
  "créer une étiquette produit avec l'IA",
  "un petit commerce et ChatGPT",
  "préparer un comité de direction avec l'IA",
  "GEO : être cité par les moteurs génératifs",
  // Secteur public : toujours accepté.
  "formation IA pour le secteur public",
  "IA dans un hôpital public",
];

describe("evaluerSujetCible — sujets refusés", () => {
  it.each(REFUSES)("refuse « %s » (%s)", (mot, raison) => {
    expect(evaluerSujetCible(mot)).toEqual({ accepte: false, raison });
  });
});

describe("evaluerSujetCible — sujets acceptés", () => {
  it.each(ACCEPTES)("accepte « %s »", (mot) => {
    expect(evaluerSujetCible(mot)).toEqual({ accepte: true });
  });
});

describe("evaluerSujetCible — cas limites", () => {
  it("refuse une chaîne vide", () => {
    expect(evaluerSujetCible("   ").accepte).toBe(false);
  });

  it("ne confond pas « eti » avec un mot qui le contient", () => {
    expect(evaluerSujetCible("formation IA pour un yeti ")).toEqual({ accepte: true });
  });

  it("ignore la casse et les accents", () => {
    expect(evaluerSujetCible("AUDIT IA POUR MAISON DE HAUTE COUTURE").accepte).toBe(false);
    expect(evaluerSujetCible("Formation IA à GRENOBLE").accepte).toBe(true);
  });

  it("un sujet qui vise explicitement TPE/PME n'est pas écarté pour la seule mention d'ETI", () => {
    expect(evaluerSujetCible("IA : différences entre TPE, PME et ETI")).toEqual({ accepte: true });
  });

  it("le luxe est écarté même si la TPE/PME est citée", () => {
    expect(evaluerSujetCible("IA pour PME du luxe").accepte).toBe(false);
  });

  it("Grenoble (siège) n'est ni refusée ni exclue d'une sélection de villes (lot S4)", () => {
    for (const mot of [
      "audit IA Grenoble innovation entreprise",
      "IA pour PME de Grenoble",
      "Formation IA à GRENOBLE",
    ])
      expect(evaluerSujetCible(mot)).toEqual({ accepte: true });
    expect(evaluerSujetCible("recette de tarte à Grenoble")).toEqual({
      accepte: false,
      raison: "sans_lien_ia",
    });
  });
});
