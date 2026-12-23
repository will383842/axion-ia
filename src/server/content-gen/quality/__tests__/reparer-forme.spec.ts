import { describe, expect, it } from "vitest";
import { evaluerTexteABlanc } from "../../porte-qualite/a-blanc";
import { compterMots, nettoyer, texteDe } from "../../porte-qualite/html";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import { corpsValide, mots, REPONSE_DIRECTE } from "../../porte-qualite/__tests__/fixtures";
import { reparerForme, reparerFormeSansRisque } from "../reparer-forme";

const TITRE = "Automatiser ses factures avec l'IA en PME : méthode en 5 étapes";
const META =
  "Les premières étapes concrètes pour un dirigeant de PME qui veut démarrer avec l'IA : choisir une tâche, mesurer le gain, puis étendre.";

const corpsSansTete = () => corpsValide().replace(/^<h1>.*<\/h1>\n<p>.*<\/p>\n/, "");

function sortie(surcharge: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: TITRE,
    metaTitle: "Automatiser ses factures avec l'IA en PME",
    metaDescription: META,
    directAnswer: REPONSE_DIRECTE,
    keyTakeaway: "Commencez par une seule tâche répétitive, mesurez le gain, puis étendez.",
    bodyHtml: corpsSansTete(),
    ...surcharge,
  };
}

/** Un bloc = un élément `<p>`, `<h2>`, `<li>`… : le déplacement ne coupe ni ne mélange aucun bloc. */
const blocs = (html: string): string[] =>
  [...nettoyer(html).matchAll(/<(p|h[1-6]|li)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)].map((m) =>
    texteDe(m[2] ?? ""),
  );

describe("reparerForme (C40)", () => {
  it("metaTitle de 57 caractères : recalculé de 38 à 45 depuis le titre existant", () => {
    const long = "Automatiser ses factures avec l'IA en PME : le guide complet";
    expect(long.length).toBeGreaterThan(45);
    const r = reparerForme(sortie({ metaTitle: long }), { contentType: "blog_article" });
    const mt = String(r.sortie.metaTitle);
    expect(r.reparations).toContain("meta_title");
    expect(mt.length).toBeGreaterThanOrEqual(38);
    expect(mt.length).toBeLessThanOrEqual(45);
    expect(TITRE.startsWith(mt)).toBe(true); // texte existant, jamais coupé ni inventé
  });

  it("aucun candidat valide : l'ancien metaTitle est gardé (la porte retient)", () => {
    const s = sortie({
      title: "Un titre de plus de quarante-cinq caractères sans aucun séparateur",
      metaTitle: "Trop long pour la fourchette de la porte qualité, vraiment trop",
    });
    const r = reparerForme(s, { contentType: "blog_article" });
    expect(r.sortie.metaTitle).toBe(s.metaTitle);
    expect(r.reparations).not.toContain("meta_title");
  });

  it("déplace sous le H1 un paragraphe existant de 20 mots ou plus", () => {
    const long = mots(30);
    const s = sortie({
      metaDescription: "",
      bodyHtml: `<p>Voici.</p>\n<p>${long}</p>\n<h2>Question 1 du dirigeant ?</h2><p>${mots(230)}</p>`,
    });
    const r = reparerForme(s, { contentType: "blog_article" });
    expect(r.reparations).toContain("reponse_sous_h1");
    expect(String(r.sortie.bodyHtml).startsWith(`<p>${long}</p>`)).toBe(true);
  });

  it("n'invente aucun texte : tous les blocs du corps réparé existaient déjà", () => {
    const s = sortie({
      metaTitle: "Automatiser ses factures avec l'IA en PME : le guide complet",
      metaDescription: "",
      bodyHtml: `<p>Voici.</p>\n<p>${mots(30)}</p>\n${corpsSansTete()}`,
    });
    const r = reparerForme(s, { contentType: "blog_article" });
    expect(r.reparations.length).toBeGreaterThan(0);
    const avant = new Set(blocs(String(s.bodyHtml)));
    for (const p of blocs(String(r.sortie.bodyHtml))) expect(avant.has(p)).toBe(true);
    expect(compterMots(texteDe(String(r.sortie.bodyHtml)))).toBe(
      compterMots(texteDe(String(s.bodyHtml))),
    );
  });

  it("rien à réparer : même référence ; type hors blog : intact", () => {
    const s = sortie();
    expect(reparerForme(s, { contentType: "blog_article" }).sortie).toBe(s);
    const autre = sortie({ metaTitle: "x".repeat(57) });
    expect(reparerForme(autre, { contentType: "case_study_local" }).sortie).toBe(autre);
  });

  it("B07 sans apport : jamais inventé par la réparation, et noté sans retenir (C50)", () => {
    const sansApport = `<p>Voici.</p>\n<p>${mots(30)}</p>\n${[1, 2, 3, 4]
      .map((i) => `<h2>Question ${i} ?</h2><p>${mots(230)}</p>`)
      .join("\n")}`;
    const r = reparerForme(sortie({ metaDescription: "", bodyHtml: sansApport }), {
      contentType: "blog_article",
    });
    const { echecs } = evaluerTexteABlanc({
      contentType: "blog_article",
      sortie: r.sortie,
      entreeJob: null,
      catalogue: [],
      reglages: REGLAGES_PAR_DEFAUT,
      maintenant: new Date("2026-12-21T10:00:00Z"),
      env: {},
    });
    expect(echecs.map((e) => e.id)).not.toContain("B07");
    expect(String(r.sortie.bodyHtml)).not.toMatch(/apport/i);
  });

  it("sans risque : une erreur rend la sortie inchangée et le motif, jamais d'exception", () => {
    const piege = Object.defineProperty({ title: TITRE }, "bodyHtml", {
      enumerable: true,
      get() {
        throw new Error("boum");
      },
    }) as Record<string, unknown>;
    const r = reparerFormeSansRisque(piege, { contentType: "blog_article" });
    expect(r.sortie).toBe(piege);
    expect(r.reparations).toEqual([]);
    expect(r.erreur).toBe("boum");
    const s = sortie();
    expect(reparerFormeSansRisque(s, { contentType: "blog_article" }).erreur).toBeUndefined();
  });
});
