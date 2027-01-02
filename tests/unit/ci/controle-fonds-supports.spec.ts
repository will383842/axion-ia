// @vitest-environment node
/**
 * Le contrôle des fonds AVANT dépôt, sur des PDF fabriqués : bon, mauvais format, page blanche, zone
 * déjà remplie. Et ses cotes, comparées aux gabarits de l'application.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";

import { cleFondFlyerA5 } from "@/features/apporteurs-reseau/documents-prives";
import {
  CLE_R2_CATALOGUE_2027_IMPRIMEUR,
  PAGES_CATALOGUE,
  ZONES,
} from "@/features/apporteurs-reseau/supports/catalogue-2027/modele";
import {
  FLYERS_A5,
  FOND_PERDU_MM,
  GABARITS,
} from "@/features/apporteurs-reseau/supports/flyers-a5/modele";

import * as controle from "../../../scripts/apporteurs/controler-fonds.mjs";

const dir = mkdtempSync(path.join(tmpdir(), "controle-fonds-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const present = (outil: string) => !spawnSync(outil, ["-v"]).error;
const sansPoppler = !present("pdftoppm") || !present("pdftotext") || !present("pdfinfo");
const sansCwebp = sansPoppler || spawnSync("cwebp", ["-version"]).error !== undefined;

const pt = (mm: number) => (mm * 72) / 25.4;

async function fabriquer(
  nom: string,
  { largeur = 154, hauteur = 216, blanche = false, texte = "" } = {},
): Promise<string> {
  const doc = await PDFDocument.create();
  const police = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 2; i++) {
    const page = doc.addPage([pt(largeur), pt(hauteur)]);
    if (blanche && i === 1) continue;
    page.drawRectangle({ x: 20, y: 300, width: 200, height: 200, color: rgb(0.4, 0.2, 0.1) });
    page.drawText("Titre du flyer", { x: 30, y: 550, size: 20, font: police });
    // La zone du téléphone du recto (ligne de base à 193,89 mm du haut).
    if (texte && i === 0) {
      page.drawText(texte, { x: pt(11), y: pt(hauteur - 193.89), size: 21, font: police });
    }
  }
  const chemin = path.join(dir, nom);
  writeFileSync(chemin, await doc.save());
  return chemin;
}

const a5 = controle.attendus("flyers")[0]!;

describe("cotes recopiées du contrôle", () => {
  it("mêmes clés, formats, zones et noms que l'application", () => {
    expect(controle.CLES_FLYERS).toEqual(FLYERS_A5.map((f) => f.cle));
    expect(controle.FOND_PERDU_MM).toBe(FOND_PERDU_MM);
    for (const format of ["a5", "depliant"] as const) {
      const g = controle.GABARITS[format];
      expect(g.page).toEqual(GABARITS[format].page);
      GABARITS[format].faces.forEach((face, i) => {
        const attendu = face
          ? [face.nom, face.telephone].map(({ x, base, largeur, corpsPt }) => ({
              x,
              base,
              largeur,
              corpsPt,
            }))
          : [];
        expect(g.zones[i]).toEqual(attendu);
      });
    }
    expect(controle.PAGES_CATALOGUE).toBe(PAGES_CATALOGUE);
    const [bureau, imprimeur] = controle.CATALOGUE;
    expect(imprimeur!.nom).toBe(CLE_R2_CATALOGUE_2027_IMPRIMEUR.split("/")[1]);
    expect(bureau!.zones[0]).toMatchObject({ x: ZONES.nom.x, base: ZONES.nom.base });
    expect(bureau!.zones[1]).toMatchObject({ x: ZONES.telephone.x, base: ZONES.telephone.base });
    for (const a of controle.attendus("flyers"))
      expect(a.nom).toBe(cleFondFlyerA5(a.cle!).split("/")[1]);
  });

  it("18 flyers, 2 fichiers de catalogue, 20 en tout", () => {
    expect(controle.attendus("flyers")).toHaveLength(18);
    expect(controle.attendus("catalogue")).toHaveLength(2);
    expect(controle.attendus("tout")).toHaveLength(20);
    expect(() => controle.attendus("rien")).toThrow();
  });
});

describe.skipIf(sansPoppler)("contrôle d'un PDF", () => {
  it("bon : aucun défaut", async () => {
    expect(controle.controler(await fabriquer("bon.pdf"), a5)).toEqual([]);
  }, 60_000);

  it.each([
    ["format.pdf", { largeur: 154.3 }, "format différent"],
    ["blanche.pdf", { blanche: true }, "page 2 blanche"],
    ["remplie.pdf", { texte: "06 12 34 56 78" }, "page 1 : zone nom et téléphone déjà remplie"],
  ])(
    "%s : refusé",
    async (nom, options, motif) => {
      const defauts = controle.controler(await fabriquer(nom, options), a5);
      expect(defauts.join()).toContain(motif);
      expect(defauts.join()).not.toContain("06 12");
    },
    60_000,
  );

  it("pas un PDF, ou absent : refusé", () => {
    const faux = path.join(dir, "faux.pdf");
    writeFileSync(faux, "bonjour");
    expect(controle.controler(faux, a5)).toEqual(["pas un PDF"]);
    expect(controle.controler(path.join(dir, "rien.pdf"), a5)).toEqual(["absent"]);
  });
});

describe.skipIf(sansCwebp)("aperçus", () => {
  it("recto et verso au format du script de dépôt, 200 Ko au plus", async () => {
    const chemin = await fabriquer("apercu.pdf");
    const faits = controle.apercus(chemin, a5, dir);
    expect(faits.map((f) => f.face)).toEqual(["recto", "verso"]);
    for (const { nom } of faits) {
      const meta = await sharp(path.join(dir, nom)).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["webp", 640, 908]);
      expect(statSync(path.join(dir, nom)).size).toBeLessThanOrEqual(controle.POIDS_MAX_APERCU);
    }
  }, 60_000);
});
