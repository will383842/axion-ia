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

/** C46 : cause légère = B11 non bloquant, motif noté « À améliorer (non bloquant) : … ». */
function noteLegere(r: { statut: string; preuves: readonly string[] }): string {
  expect(r.statut).not.toBe("echec");
  return r.preuves.filter((p) => p.startsWith("À améliorer (non bloquant) : ")).join(" ");
}

const CLE = "Commencez par une seule tâche répétitive, mesurez le gain, puis étendez.";
const corps = corpsValide().replace(/<h1>.*?<\/h1>/, "");

describe("B11 : le contenu valide n'est jamais refusé", () => {
  it("les 365 sujets de PLAN_365 : B11 ne refuse que sur le titre, jamais sur le reste, avec un motif lisible", () => {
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
          // Jamais coupé : `null` donne un metaTitle vide, que B11 retient (« metaTitle à rédiger »).
          metaTitle: metaTitleDepuisQuestion(sujet.question) ?? "",
          metaDescription: metaDescriptionDepuis(reponse),
          directAnswer: reponse,
          keyTakeaway: CLE,
          bodyHtml: corps,
        },
        "blog_from_title",
      );
      // Les titres du plan 365 n'ont pas été écrits pour 45-70 / 38-45 : ils peuvent être retenus, et
      // seulement pour un motif de titre. Méta-description, Markdown, réponse directe : jamais.
      if (r.statut !== "ok" && !/titre|metaTitle/i.test(r.raison ?? "")) {
        refus.push(`${sujet.id} : ${r.raison}`);
      }
      if (r.statut !== "ok") {
        expect(r.raison).not.toMatch(/méta-description|Markdown|réponse directe/i);
      }
    });
    expect(refus).toEqual([]);
  });

  it("guide pilier : H1 de 45 à 70 caractères, metaTitle 38-45 : accepté", () => {
    for (const n of [45, 60, 70]) {
      const r = b11(
        {
          title: "Guide complet pour piloter l'IA dans une PME".padEnd(n, "x").slice(0, n),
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

  it("un H1 de 44 ou de 71 caractères est noté sans bloquer (C46), un H1 de 60 passe", () => {
    const base = {
      metaTitle: "Guide pilier IA en PME : par où commencer",
      metaDescription: metaDescriptionDepuis(mots(50)),
      directAnswer: mots(50),
      keyTakeaway: CLE,
      bodyHtml: corps,
    };
    const h1 = (n: number) =>
      "Automatiser la facturation d'une PME de services".padEnd(n, "x").slice(0, n);
    expect(noteLegere(b11({ ...base, title: h1(44) }, "blog_article"))).toMatch(/\(H1\).*44/);
    expect(noteLegere(b11({ ...base, title: h1(71) }, "blog_article"))).toMatch(/\(H1\).*71/);
    expect(b11({ ...base, title: h1(60) }, "blog_article").statut).toBe("ok");
  });

  it("le défaut reste noté (non bloquant, C46) : metaTitle trop long ou avec la marque", () => {
    const base = {
      title: "Un titre de page de taille normale pour la PME",
      metaDescription: metaDescriptionDepuis(mots(50)),
      directAnswer: mots(50),
      keyTakeaway: CLE,
      bodyHtml: corps,
    };
    expect(noteLegere(b11({ ...base, metaTitle: "x".repeat(60) }, "blog_article"))).toMatch(
      /metaTitle/,
    );
    expect(
      noteLegere(
        b11({ ...base, metaTitle: "Démarrer avec Axion-IA en PME dès demain" }, "blog_article"),
      ),
    ).toMatch(/marque/);
  });

  it("le contenu valide de référence passe toujours", () => {
    expect(
      evaluerPorte(contenuValide(), contexteValide()).criteres.find((c) => c.id === "B11")!.statut,
    ).toBe("ok");
  });
});
