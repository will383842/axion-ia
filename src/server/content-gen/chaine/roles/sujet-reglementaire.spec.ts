import { describe, expect, it } from "vitest";
import { sujetReglementaire } from "./peu-de-sources";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";

describe("sujet de loi ou de réglementation", () => {
  it.each([
    "Quelle TVA sur une prestation ?",
    "Impôt sur les sociétés : que change l'IA ?",
    "IMPOTS et tri des factures",
    "Contrôle fiscal : comment se préparer ?",
    "Obligations fiscales",
    "Fiscalité des associations",
    "Les contrôles fiscaux",
    "Durée du travail : comment la suivre ?",
    "Licenciements : préparer le dossier",
    "Contrats de travail et planning",
    "Protéger les données personnelles des clients",
    "Une donnée à caractère personnel dans un tableur",
    "Le RGPD au bureau",
    "Gérer les arrêts maladie",
    "Arrêt de travail : qui prévenir ?",
    "Mettre à jour le Document Unique",
    "Les documents uniques d'évaluation des risques",
    "Aides et subventions pour les PME",
    "Quelles aides publiques pour se numériser ?",
    "Comment obtenir des aides à la numérisation ?",
    "Une subvention pour notre association",
    "Facturation électronique : par où commencer ?",
    "Les factures électroniques",
    "Déclarations URSSAF",
    "Calcul des cotisations sociales",
    "L'IA Act et les TPE",
    "Vidéosurveillance dans l'entrepôt",
    "La VIDEOSURVEILLANCE au magasin",
    "Santé et sécurité au travail",
    "Sante et securite au travail",
    // Déjà détectés avant : gardés.
    "Que dit la loi ?",
    "La T.V.A. des associations",
    "Ce que change l'AI-Act",
    "L'IA-Act et les mairies",
    "Les décrets et règlements",
    "Une mention légale obligatoire",
  ])("détecté : %s", (t) => {
    expect(sujetReglementaire(t)).toBe(true);
  });

  it.each([
    "L'IA aide les PME à gagner du temps",
    "Une aide à la décision pour le dirigeant",
    "L'outil aide à l'embauche de vos futurs collègues",
    "Comment les aides-soignantes remplissent les transmissions",
    "Ce qui impose une nouvelle organisation",
    "Organiser les tournées des aides à domicile",
    "Imposer une méthode de rangement",
    "Comment gagner du temps au bureau ?",
    "Ranger un document dans un dossier unique",
    "Gérer les licences logicielles",
    "La durée d'un projet de travail collaboratif",
  ])("non détecté : %s", (t) => {
    expect(sujetReglementaire(t)).toBe(false);
  });

  it("lit aussi le mot-clé", () => {
    expect(sujetReglementaire("Comment s'organiser ?", "facturation électronique")).toBe(true);
  });
});

describe("consigne de la FAQ quand le brief fournit moins de 4 questions", () => {
  it("« répondre à chacune » ne contredit plus « laisse la FAQ vide »", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      "Quand il en fournit au moins 4, réponds à chacune des questions marquées",
    );
  });
});
