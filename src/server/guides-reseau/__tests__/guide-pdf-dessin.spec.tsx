// @vitest-environment node
// REFONTE-525 — guide simple au dessin accepté : mêmes mots qu'avant, titres jamais seuls, bornes tenues.
import React from "react";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { GuidePdf, rendreGuidePdf } from "../guide-pdf";
import { pagesDuPdf, type ContenuGuide } from "../fabrique-pdf";
import { GUIDE_525, sacDeMots } from "./mots-guide.spec-util";
// Relevés sur le rendu d'AVANT (même fonction, même guide).
import AVANT from "./mots-guide-avant-525.json";

const avecPdftotext = !spawnSync("pdftotext", ["-v"]).error;

function pagesTexte(pdf: Buffer): string[] {
  const f = join(mkdtempSync(join(tmpdir(), "guide-")), "g.pdf");
  writeFileSync(f, pdf);
  return execFileSync("pdftotext", ["-enc", "UTF-8", f, "-"])
    .toString("utf8")
    .split("\f")
    .slice(0, -1);
}

const para = (n: number) =>
  "Un paragraphe de contenu sur votre métier. "
    .repeat(Math.ceil(n / 43))
    .slice(0, n)
    .trim();

describe("guide : mêmes mots qu'avant le dessin", () => {
  it("seuls changements : le slogan ajouté et le nom de marque", () => {
    const apres = sacDeMots(<GuidePdf contenu={GUIDE_525} />);
    const slogan = sacDeMots(<>{SLOGAN_AXION_COURT}</>);
    const mots = new Set([...Object.keys(AVANT), ...Object.keys(apres)]);
    // REFONTE-530 : « Axion IA » devient « Axion-IA.com » (couverture, trois pieds, bouton) ;
    // seule la raison sociale « AXION IA SAS » garde les deux mots.
    const releve = AVANT as Record<string, number>;
    const avant: Record<string, number> = {
      ...releve,
      axion: releve.axion! - 5,
      ia: releve.ia! - 5,
      "axion-ia.com": (releve["axion-ia.com"] ?? 0) + 5,
    };
    const perdus = [...mots].filter((m) => (apres[m] ?? 0) < (avant[m] ?? 0));
    const ajoutes = [...mots].filter((m) => (apres[m] ?? 0) > (avant[m] ?? 0) && !(m in slogan));
    expect(perdus).toEqual([]);
    expect(ajoutes).toEqual([]);
  });
});

describe("guide : mise en page", () => {
  it.skipIf(!avecPdftotext).each([120, 400, 700, 1000, 1300, 1500])(
    "paragraphes de %i caractères : aucun titre de section seul en bas de page",
    async (n) => {
      const contenu: ContenuGuide = {
        ...GUIDE_525,
        sections: Array.from({ length: 8 }, (_, i) => ({
          titre: `Chapitre numéro ${i + 1} du guide`,
          paragraphes: [para(n), para(n)],
          puces: i % 2 ? ["Premier point à retenir.", "Second point à retenir."] : [],
        })),
      };
      const pdf = await rendreGuidePdf(contenu);
      // Pages intérieures : sans couverture, sommaire ni page de fin.
      for (const page of pagesTexte(pdf).slice(2, -1)) {
        const lignes = page
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          // Pied : « Axion-IA.com » et la pagination.
          .filter((l) => l !== "Axion-IA.com" && !/^\d+ \/ \d+$/.test(l));
        expect(lignes.at(-1) ?? "").not.toMatch(/^((\d\d )?(Chapitre numéro.*|\d\d)|À retenir)$/);
      }
    },
    60_000,
  );

  it.skipIf(!avecPdftotext)(
    "titres longs : chaque titre de section est suivi de texte sur sa page",
    async () => {
      const contenu: ContenuGuide = {
        ...GUIDE_525,
        sections: Array.from({ length: 6 }, (_, i) => ({
          titre: `Partie ${i + 1} : ${"un titre de section vraiment long ".repeat(3)}`.slice(
            0,
            120,
          ),
          paragraphes: [para(1500), para(900)],
          puces: Array(4).fill(para(300)),
        })),
      };
      const pdf = await rendreGuidePdf(contenu);
      let titres = 0;
      for (const page of pagesTexte(pdf).slice(2, -1)) {
        const plat = page.replace(/\s+/g, " ");
        for (const m of plat.matchAll(/Partie \d : un titre/g)) {
          titres += 1;
          expect(plat.slice(m.index)).toContain("Un paragraphe de contenu");
        }
        // Un « À retenir » n'est jamais le dernier texte de la page.
        expect(plat).not.toMatch(/À retenir (Axion-IA\.com|\d+ \/ \d+|\s)*$/);
      }
      expect(titres).toBe(6);
    },
    60_000,
  );

  it("titre de 120 caractères, 20 sections, 10 puces de 300 caractères : se rend, borné", async () => {
    const contenu: ContenuGuide = {
      ...GUIDE_525,
      titre:
        "Organiser durablement le suivi administratif de votre entreprise artisanale et de toutes ses équipes de terrain partout",
      sections: Array.from({ length: 20 }, (_, i) => ({
        titre: `Partie ${i + 1} : ${"un titre de section vraiment long ".repeat(3)}`.slice(0, 120),
        paragraphes: [para(1500)],
        puces: i === 0 ? Array(10).fill(para(300)) : [],
      })),
    };
    const pages = pagesDuPdf(await rendreGuidePdf(contenu));
    expect(pages).toBeLessThanOrEqual(30);
  }, 90_000);

  it.skipIf(!avecPdftotext)(
    "aucun signe absent des polices dans le texte fixe",
    async () => {
      const pdf = await rendreGuidePdf(GUIDE_525);
      expect(pagesTexte(pdf).join("")).not.toMatch(/[≥→�]/);
    },
    60_000,
  );
});
