import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHOIX_FERMES_V2,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
} from "../donnees/questionnaires";
import { questionsAmeliorables, SECTIONS_PAGE } from "../sections-page";

describe("SECTIONS_PAGE", () => {
  it("(i) ordre exact des neuf sections (maquette v4 : zone, terrain, puis pourquoi ; venue à l'IA et région dans « Qui est X »)", () => {
    expect(SECTIONS_PAGE.map((s) => s.id)).toEqual([
      "intitule",
      "presentation",
      "chemin_ia",
      "region_aime",
      "parcours",
      "secteurs",
      "zone",
      "terrain",
      "pourquoi_axion",
    ]);
  });

  it("(j) chaque question v2 appartient à exactement une section", () => {
    // Les réponses à cliquer (lot 2a) ne nourrissent aucune section : le rédacteur ne les reçoit pas encore (lot 2b).
    const hors = [
      "prenom",
      "presenteeComme",
      "lieu",
      "afficherVille",
      ...Object.keys(CHOIX_FERMES_V2),
    ];
    const toutes = [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2]
      .map((x) => x.id)
      .filter((id) => !hors.includes(id));
    for (const id of toutes) {
      expect(SECTIONS_PAGE.filter((s) => s.questions.includes(id)).length, id).toBe(1);
    }
    for (const id of Object.keys(CHOIX_FERMES_V2)) {
      expect(
        SECTIONS_PAGE.some((s) => s.questions.includes(id)),
        id,
      ).toBe(false);
    }
    for (const q of [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2]) {
      const s = SECTIONS_PAGE.find((x) => x.questions.includes(q.id));
      expect(q.section, q.id).toBe(s?.id);
    }
  });

  it("(k) terrain non améliorable, intitulé améliorable", () => {
    expect(SECTIONS_PAGE.find((s) => s.id === "terrain")!.ameliorable).toBe(false);
    expect(SECTIONS_PAGE.find((s) => s.id === "intitule")!.ameliorable).toBe(true);
  });

  it("(l) questionsAmeliorables exclut périodes, noms de secteur, langues, réseaux, terrain", () => {
    const q = questionsAmeliorables();
    expect(q.some((id) => /^etape_\d_periode$|^secteur_\d_nom$|^terrain_/.test(id))).toBe(false);
    expect(q).not.toContain("langues");
    expect(q).not.toContain("reseaux");
    expect(q).toEqual(
      expect.arrayContaining([
        "intitule",
        "presentation",
        "etape_2_texte",
        "secteur_3_phrase",
        "chemin_ia",
        "zone",
      ]),
    );
  });

  it("(m) le module n'importe rien de src/server", () => {
    const src = readFileSync(join(process.cwd(), "src/lib/equipe/sections-page.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["'][^"']*(src\/)?server\//);
    expect(src).not.toMatch(/@\/server/);
  });

  it("(n) aucun mot interdit côté clients (décision n° 63) dans les titres de section", () => {
    for (const s of SECTIONS_PAGE) {
      expect(s.titre, s.id).not.toMatch(/ind[ée]pendant|freelance|apporteur d'affaires/i);
    }
    expect(SECTIONS_PAGE[0]!.titre).toBe(
      "{Prénom}, {collaboratrice|collaborateur} Axion-IA.com à {Lieu}",
    );
  });
});
