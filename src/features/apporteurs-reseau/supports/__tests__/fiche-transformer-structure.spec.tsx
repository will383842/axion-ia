// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jsQR from "jsqr";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { SITE_URL } from "@/lib/site-url";

import { modeleAffiche } from "../affiche-journee-ia";
import { CLE_FICHE_TRANSFORMER_STRUCTURE, ficheServie } from "../catalogue";
import {
  MESURE,
  PAS,
  STRUCTURES,
  VARIANTES_TITRE,
  modeleFicheTransformerClient,
  toutLeTexte,
} from "../fiche-transformer-structure";
import { rendreFicheTransformerStructurePdf } from "../fiche-transformer-structure-pdf";

/**
 * La fiche « Transformer votre structure avec l'IA » : une page, les textes clés, aucun mot interdit, version
 * client sans apporteur (mais avec le bloc Axion-IA.com et un QR vers le site).
 */
const poppler = spawnSync("pdftotext", ["-v"]).error === undefined;

function dansUnDossier<T>(f: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "fiche-ts-"));
  try {
    return f(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
function texte(pdf: Buffer): string {
  return dansUnDossier((dir) => {
    const f = join(dir, "f.pdf");
    writeFileSync(f, pdf);
    return spawnSync("pdftotext", ["-layout", f, "-"], { encoding: "utf8" }).stdout;
  });
}
function pages(pdf: Buffer): number {
  return dansUnDossier((dir) => {
    const f = join(dir, "f.pdf");
    writeFileSync(f, pdf);
    const info = spawnSync("pdfinfo", [f], { encoding: "utf8" }).stdout;
    return Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0);
  });
}
function qrDecodes(pdf: Buffer): string[] {
  return dansUnDossier((dir) => {
    const f = join(dir, "f.pdf");
    writeFileSync(f, pdf);
    expect(spawnSync("pdftoppm", ["-r", "150", f, join(dir, "p")]).status).toBe(0);
    const trouves: string[] = [];
    for (const nom of spawnSync("ls", [dir], { encoding: "utf8" }).stdout.split("\n")) {
      if (!nom.endsWith(".ppm")) continue;
      const buf = readFileSync(join(dir, nom));
      const tete = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(buf.subarray(0, 40).toString("latin1"))!;
      const w = Number(tete[1]);
      const h = Number(tete[2]);
      const rvb = buf.subarray(buf.length - w * h * 3);
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        rgba[i * 4] = rvb[i * 3]!;
        rgba[i * 4 + 1] = rvb[i * 3 + 1]!;
        rgba[i * 4 + 2] = rvb[i * 3 + 2]!;
        rgba[i * 4 + 3] = 255;
      }
      const code = jsQR(rgba, w, h);
      if (code) trouves.push(code.data);
    }
    return trouves;
  });
}

function verifierInterdits(t: string): void {
  expect(t).not.toContain("!");
  expect(t.replace(/non garanti/gi, "")).not.toMatch(/garanti/i);
  expect(t).not.toMatch(/obligatoire|collaborateurs?\b/i);
  expect(t).not.toMatch(/questionnaire|formulaire|prix ferme|45\s*min/i);
  expect(t).not.toMatch(/Aucun gain garanti|(?<!RCS )Grenoble|généré(e)? par IA|mise en relation/i);
  expect(t).not.toMatch(/freelance|indépendant|apporteur|votre intervenant|7 fuites/i);
  expect(t).not.toMatch(/\b(?:backlink|dofollow|SEO)\b|Établi IA/);
  expect(t).not.toMatch(/TPE et PME/i);
  expect(t).not.toMatch(/gratuit\b.*Bras droit|Bras droit.*gratuit/i);
}

const NOM = { prenom: "Camille", nom: "Durand", telephone: "0612345678" };

describe("textes de la fiche Transformer votre structure", () => {
  const t = toutLeTexte();
  it("aucun mot interdit", () => verifierInterdits(t));
  it("toutes les structures sont écrites visiblement", () => {
    for (const mot of [
      "TPE",
      "PME",
      "ETI",
      "association",
      "fédération",
      "confédération",
      "collectivité",
      "établissement",
    ])
      expect(STRUCTURES).toContain(mot);
  });
  it("l'ordre d'idées : fonctionnement, coût, outil, transformation, puis comment on commence", () => {
    expect(PAS.map((p) => p.titre)).toEqual([
      "Votre fonctionnement",
      "Ce qui vous coûte",
      "Le bon outil",
      "La transformation",
    ]);
    expect(t.indexOf("Comment on commence")).toBeGreaterThan(
      t.indexOf("La transformation, mesurée"),
    );
  });
  it("le calcul est un exemple explicite, chiffres fictifs, non garanti", () => {
    expect(MESURE.exemple).toMatch(/Exemple de calcul, non garanti/);
    expect(MESURE.exemple).toMatch(/Chiffres fictifs/);
  });
  it("deux variantes de titre sont proposées", () => {
    expect(VARIANTES_TITRE).toHaveLength(2);
  });
  it("le catalogue la sert, à la clé attendue", () => {
    expect(ficheServie(CLE_FICHE_TRANSFORMER_STRUCTURE)?.titre).toBe(
      "Transformer votre structure avec l'IA",
    );
  });
});

describe.skipIf(!poppler)("rendu PDF de la fiche", () => {
  it("version apporteur : une page, textes clés, nom, téléphone et QR de l'apporteur", async () => {
    const m = modeleAffiche({
      ...NOM,
      photo: null,
      urlQr: "https://axion-ia.com/c/ABCDEF",
      pageEnLigne: true,
      palette: null,
    });
    const pdf = await rendreFicheTransformerStructurePdf(m, "bureau");
    expect(pdf.byteLength).toBeGreaterThan(5_000);
    expect(pages(pdf)).toBe(1);
    const t = texte(pdf);
    expect(t).toMatch(/Transformer votre structure/);
    expect(t).toMatch(/votre fonctionnement/);
    expect(t).toMatch(/ce qui se fait tout seul/);
    expect(t).toMatch(/confédération/);
    expect(t).toMatch(/appelez Camille/);
    expect(t).toMatch(/DURAND/);
    expect(t).toMatch(/Exemple de calcul, non garanti/);
    verifierInterdits(t);
    expect(qrDecodes(pdf)).toEqual(["https://axion-ia.com/c/ABCDEF"]);
  }, 60_000);

  it("version client : une page, bloc Axion-IA.com et QR vers le site, aucune trace d'apporteur", async () => {
    const m = modeleFicheTransformerClient();
    expect(m.sansApporteur).toBe(true);
    const pdf = await rendreFicheTransformerStructurePdf(m, "bureau");
    if (process.env["FICHE_TS_SORTIE"]) writeFileSync(process.env["FICHE_TS_SORTIE"], pdf);
    expect(pages(pdf)).toBe(1);
    const t = texte(pdf);
    expect(t).toMatch(/Axion-IA\.com/);
    expect(t).toMatch(/axion-ia.?com\/appel/);
    for (const re of [
      /Camille/,
      /DURAND/i,
      /06\s?12/,
      /appelez/i,
      /votre contact/i,
      /Scannez/i,
      /propre statut/i,
    ])
      expect(t).not.toMatch(re);
    verifierInterdits(t);
    const qr = qrDecodes(pdf);
    expect(qr).toHaveLength(1);
    expect(qr[0]).toBe(`${SITE_URL}/fr/appel`);
  }, 60_000);

  it("sortie imprimeur : toujours une page", async () => {
    const pdf = await rendreFicheTransformerStructurePdf(
      modeleFicheTransformerClient(),
      "imprimeur",
    );
    expect(pages(pdf)).toBe(1);
  }, 60_000);
});
