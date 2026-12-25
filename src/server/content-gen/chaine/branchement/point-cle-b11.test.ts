/**
 * C37b : le point clé (keyTakeaway) va de la réponse directe du rédacteur jusqu'au critère B11 de la
 * porte, sans migration. Le rédacteur produit la réponse directe (consigne et schéma : `directAnswer`
 * obligatoire) ; le code en tire le point clé (`pointCleDepuis`, aucun mot ajouté) ; l'adaptateur le
 * transmet à la porte (`keyTakeaway`) ; B11 exige 5 mots au moins.
 */
import { describe, expect, it } from "vitest";
import { PROMPT_REDACTEUR_SYSTEME } from "../roles/redacteur";
import { evaluerB11 } from "../../porte-qualite/criteres/completude";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite";
import type { ContextePorte } from "../../porte-qualite/types";
import { pointCleDepuis, type EntreePorte } from "../contrat-porte";
import { contenuPorteDepuisEntree } from "./porte-adaptateur";

const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const ctx = {
  reglages: REGLAGES_PAR_DEFAUT,
  maintenant: new Date("2026-12-21T10:00:00Z"),
  financementPublicAutorise: false,
  hotesInternes: ["axion-ia.com"],
} as unknown as ContextePorte;

function entreeAvec(directAnswer: string): EntreePorte {
  const h2 = (i: number) =>
    `<h2>Titre de section numéro ${i}</h2><p>${mots(300)} <a href="https://www.insee.fr/s${i}">source</a></p>`;
  return {
    contenuId: "j",
    titre: "Seuil de rentabilité : le calculer en clair",
    metaDescription: "Une description.",
    corps: `<p>${directAnswer}</p>${[1, 2, 3, 4, 5].map(h2).join("")}`,
    ...(pointCleDepuis(directAnswer) !== undefined
      ? { pointCle: pointCleDepuis(directAnswer)! }
      : {}),
    dossierPreuves: [],
    brief: { requetePrincipale: "seuil de rentabilité", intention: "information" as const },
    reecrituresFaites: 0,
  };
}

describe("C37b (3) : point clé", () => {
  it("le rédacteur est tenu de produire la réponse directe, source du point clé (consigne)", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(/directAnswer/);
  });

  it("une réponse directe de 5 mots ou plus donne un point clé de 5 mots ou plus, sans mot ajouté", () => {
    const direct =
      "Le seuil de rentabilité se calcule en divisant les charges fixes par le taux de marge. Détail ensuite.";
    const pc = pointCleDepuis(direct)!;
    expect(pc.split(/\s+/).length).toBeGreaterThanOrEqual(5);
    expect(direct.startsWith(pc)).toBe(true);
  });

  it("bout en bout : le point clé est transmis à la porte (keyTakeaway) et B11 ne le reproche plus", () => {
    const direct = `Le seuil de rentabilité se calcule en divisant les charges fixes par le taux de marge. ${mots(60)}`;
    const c = contenuPorteDepuisEntree(entreeAvec(direct), "blog_article", ctx.maintenant);
    expect(c?.keyTakeaway).toBeTruthy();
    expect(c!.keyTakeaway!.split(/\s+/).length).toBeGreaterThanOrEqual(5);
    const r = evaluerB11(c!, ctx, REGLAGES_PAR_DEFAUT);
    // C46 : un point clé manquant serait noté dans les preuves (cause légère) : vérifier les deux.
    expect([r.raison ?? "", ...r.preuves].join(" ")).not.toMatch(/Point clé/);
  });

  it("sans point clé (réponse directe vide), B11 le reproche : le défaut n'est pas masqué", () => {
    const c = contenuPorteDepuisEntree(
      { ...entreeAvec(mots(60)), pointCle: "" },
      "blog_article",
      ctx.maintenant,
    );
    // C46 : cause légère, notée « À améliorer (non bloquant) » dans les preuves si rien d'autre ne bloque.
    const r = evaluerB11(c!, ctx, REGLAGES_PAR_DEFAUT);
    expect([r.raison ?? "", ...r.preuves].join(" ")).toMatch(/Point clé/);
  });
});
