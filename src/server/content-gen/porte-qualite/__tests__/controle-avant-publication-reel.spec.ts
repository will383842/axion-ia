import { describe, expect, it } from "vitest";
import { evaluerPorte } from "../porte";
import { contenuDepuisSortie } from "../observation";
import { contenuValide, contexteValide, corpsValide, mots } from "./fixtures";
import { PLAN_365 } from "../../plan-365/donnees";
import { metaDescriptionDepuis } from "../../chaine/orchestrateur";
import { metaTitleDepuisQuestion } from "../../chaine/branchement/adaptateurs";

/**
 * Aucun contenu valide ne doit être refusé par B11 : on passe des sujets RÉELS dans `evaluerPorte`
 * (la vraie porte, rien de simulé), avec la sortie telle que chaque générateur la produit.
 */
function b11(sortie: Record<string, unknown>, contentType: string) {
  const c = contenuDepuisSortie(contentType, sortie, new Date("2026-12-16T10:00:00Z"));
  expect(c).not.toBeNull();
  const v = evaluerPorte(c!, contexteValide());
  return v.criteres.find((x) => x.id === "B11")!;
}

const CLE = "Commencez par une seule tâche répétitive, mesurez le gain, puis étendez.";
const corps = corpsValide().replace(/<h1>.*?<\/h1>/, "");

describe("B11 : le contenu valide n'est jamais refusé", () => {
  it("les 365 sujets de PLAN_365 (titre = question, méta de la chaîne) passent B11", () => {
    expect(PLAN_365).toHaveLength(365);
    const refus: string[] = [];
    PLAN_365.forEach((sujet, i) => {
      // Réponses directes de 40 à 60 mots, avec ou sans ponctuation interne.
      const nb = 40 + (i % 21);
      const reponse =
        i % 3 === 0 ? mots(nb) : `${mots(Math.floor(nb / 2))}. ${mots(nb - Math.floor(nb / 2))}`;
      const r = b11(
        {
          title: sujet.question,
          metaTitle: metaTitleDepuisQuestion(sujet.question),
          metaDescription: metaDescriptionDepuis(reponse),
          directAnswer: reponse,
          keyTakeaway: CLE,
          bodyHtml: corps,
        },
        "blog_from_title",
      );
      if (r.statut !== "ok") refus.push(`${sujet.id} : ${r.raison}`);
    });
    expect(refus).toEqual([]);
  });

  it("guide pilier : H1 de 60 à 90 caractères, metaTitle 40-49 : accepté", () => {
    for (const n of [60, 75, 90]) {
      const r = b11(
        {
          title: "Guide complet pour piloter l'IA dans une PME ".padEnd(n, "x").slice(0, n),
          metaTitle: "Guide pilier IA en PME : par où commencer",
          metaDescription: metaDescriptionDepuis(mots(55)),
          directAnswer: mots(55),
          keyTakeaway: CLE,
          bodyHtml: corps,
        },
        "guide_pilier",
      );
      expect(r.statut, `${n} : ${r.raison}`).toBe("ok");
    }
  });

  it("actualité depuis un flux : H1 de 45 à 70 caractères sans clamp : accepté", () => {
    for (const n of [45, 61, 70]) {
      const r = b11(
        {
          title: "Une actualité de l'IA qui concerne les dirigeants de PME "
            .padEnd(n, "x")
            .slice(0, n),
          metaTitle: "Actualité IA : ce que les PME doivent retenir",
          metaDescription: metaDescriptionDepuis(mots(45)),
          directAnswer: mots(45),
          keyTakeaway: CLE,
          bodyHtml: corps,
        },
        "blog_from_rss",
      );
      expect(r.statut, `${n} : ${r.raison}`).toBe("ok");
    }
  });

  it("le défaut reste refusé : metaTitle trop long ou avec la marque", () => {
    const base = {
      title: "Un titre de page de taille normale pour la PME",
      metaDescription: metaDescriptionDepuis(mots(50)),
      directAnswer: mots(50),
      keyTakeaway: CLE,
      bodyHtml: corps,
    };
    expect(b11({ ...base, metaTitle: "x".repeat(60) }, "blog_article").raison).toMatch(/metaTitle/);
    expect(
      b11({ ...base, metaTitle: "Démarrer avec Axion-IA en PME dès demain" }, "blog_article")
        .raison,
    ).toMatch(/marque/);
  });

  it("le contenu valide de référence passe toujours", () => {
    expect(
      evaluerPorte(contenuValide(), contexteValide()).criteres.find((c) => c.id === "B11")!.statut,
    ).toBe("ok");
  });
});
