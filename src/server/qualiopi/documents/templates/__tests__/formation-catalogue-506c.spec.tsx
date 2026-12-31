// @vitest-environment node

/**
 * REFONTE-506 : les autres pièces au dessin « formation » avec les formations du catalogue
 * (intitulés, objectifs en compétences), et la grille avec de longues recommandations.
 */

import { renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { collectPdfText } from "../../collect-pdf-text";
import { ConvocationPdf } from "../convocation";
import { ProgrammeFormationPdf } from "../programme-formation";
import { GrilleEvaluationPdf } from "../grille-evaluation";
import { SatisfactionPdf } from "../satisfaction";
import { SatisfactionRempliePdf } from "../satisfaction-remplie";
import { CAS_493, element493, type Cas493, type Piece493 } from "./formation-cas-493.spec-util";
import { IDENTITE } from "./fixtures-documents-formation";
import { donneesProgramme } from "./formation-catalogue-506.spec-util";
import { collisions, compter, corps, horsPage, relire, serre } from "./pdf-boites-506.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const GABARITS: Partial<Record<Piece493, unknown>> = {
  convocation: ConvocationPdf,
  satisfaction: SatisfactionPdf,
  "satisfaction-remplie": SatisfactionRempliePdf,
  grille: GrilleEvaluationPdf,
};

const base = (piece: Piece493, nom: string): Cas493 =>
  CAS_493.find((c) => c.piece === piece && c.nom === nom)!;

async function lire(c: Cas493, data: Record<string, unknown>) {
  const alertes = vi.spyOn(console, "warn").mockImplementation(() => {});
  const pdf = await renderToBuffer(element493(GABARITS[c.piece], { ...c, data }) as never);
  const tropHaut = alertes.mock.calls.filter((a) => a.join(" ").includes("can't wrap"));
  alertes.mockRestore();
  const lu = await relire(pdf);
  expect(tropHaut).toEqual([]);
  expect(collisions(lu).slice(0, 5)).toEqual([]);
  expect(horsPage(lu).slice(0, 5)).toEqual([]);
  return lu;
}

describe("REFONTE-506 : autres pièces, formations du catalogue", () => {
  for (const f of FORMATIONS_V2) {
    it(`${f.slugFr} : convocation, satisfaction et grille`, async () => {
      const p = donneesProgramme(f);
      for (const [piece, nom] of [
        ["convocation", "presentiel"],
        ["convocation", "distanciel"],
        ["satisfaction", "vierge"],
        ["satisfaction-remplie", "chaud"],
      ] as const) {
        const c = base(piece, nom);
        await lire(c, { ...c.data, intituleFormation: p.intitule, dureeHeures: p.dureeHeures });
      }
      const g = base("grille", "notee");
      const competences = p.objectifs.map((libelle) => ({ libelle, note: 3 }));
      const lu = await lire(g, { ...g.data, intituleFormation: p.intitule, competences });
      const { texte } = corps(lu);
      for (const o of p.objectifs) expect(compter(texte, serre(o)), o).toBe(1);
    }, 120_000);
  }
});

describe("REFONTE-506 : grille, longues recommandations", () => {
  for (const n of [4000, 6000]) {
    it(`${n} signes : tout est imprimé une fois, les signatures restent ensemble`, async () => {
      const g = base("grille", "notee");
      const recommandations = Array.from(
        { length: Math.ceil(n / 60) },
        (_, i) => `Conseil ${i + 1} : poursuivre la pratique sur des cas réels.`,
      )
        .join(" ")
        .slice(0, n);
      const lu = await lire(g, { ...g.data, recommandations });
      const { texte, pageDe } = corps(lu);
      expect(compter(texte, serre(recommandations))).toBe(1);
      // Les deux cadres de signature et leurs noms sont sur la même page.
      const pages = [
        "Signature du formateur",
        "Signature du / de la stagiaire",
        "Nom : Sam Formateur",
        "Nom : Claire Fontaine",
      ].map((m) => pageDe[texte.lastIndexOf(serre(m))]);
      expect(new Set(pages).size).toBe(1);
      expect(pages[0]).toBeDefined();
    }, 60_000);
  }
});

describe("REFONTE-506 : mentions", () => {
  it("programme sans intitulé : « Non renseigné »", () => {
    const data = { ...donneesProgramme(FORMATIONS_V2[0]!), intitule: " " };
    const texte = collectPdfText(<ProgrammeFormationPdf data={data} identite={IDENTITE} />);
    expect(texte).toContain("Non renseigné");
  });

  it("convocation à distance : le débit s'écrit sans signe", () => {
    const texte = collectPdfText(element493(ConvocationPdf, base("convocation", "distanciel")));
    expect(texte).toContain("(5 Mbit/s ou plus, recommandé).");
    expect(texte).not.toContain(">=");
  });
});
