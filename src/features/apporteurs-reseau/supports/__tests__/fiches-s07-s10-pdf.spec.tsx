// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { exigerPagesMm, exigerPolicesIncorporees } from "./pdf-imprimeur-controles";
import { ficheMiseEnPlace } from "../fiches/mise-en-place";
import { ficheProchaineEtape } from "../fiches/prochaine-etape";
import { PHRASE_MISSION, PHRASE_STATUT } from "../mention";
import { modeleFiche } from "../modele-fiche";
import {
  FP,
  PAGE_A5_MM,
  TAILLE_FICHE_A5,
  TAILLE_FICHE_A5_IMPRIMEUR,
  TAILLE_FICHE_IMPRIMEUR,
  nomFichierFiche,
  rendreFichePdf,
  reponseFichePdf,
  taillePage,
} from "../fiche-prospect-pdf";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const PT = 72 / 25.4;
const ID = {
  prenom: "Camille",
  nom: "Durand",
  telephone: "0612345678",
  email: "camille@exemple.test",
};
const LONG = {
  prenom: "Marie-Charlotte",
  nom: "de Villeneuve-Montmorency",
  telephone: "0612345678",
  email: "marie-charlotte.de-villeneuve-montmorency@cabinet-conseil-exemple.test",
};
const FICHES = [
  ["mise-en-place", ficheMiseEnPlace, { bureau: [210, 297], imprimeur: [213, 300] }],
  ["prochaine-etape", ficheProchaineEtape, { bureau: [148, 210], imprimeur: [151, 213] }],
] as const;
const SORTIES = ["bureau", "imprimeur"] as const;
const modele = (f: () => ReturnType<typeof ficheMiseEnPlace>, id = ID, hors = false) =>
  modeleFiche(f(), id, {
    palette: "neutre",
    accord: "f",
    urlQr: URL_QR,
    ...(hors ? { pageEnLigne: false } : {}),
  });
const boite = (b: Buffer): [number, number] => {
  const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(b.toString("latin1"));
  return [Number(m?.[1]), Number(m?.[2])];
};
const nbPages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
function contenu(b: Buffer): string {
  const brut = b.toString("latin1");
  const flux: string[] = [brut];
  for (const f of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      flux.push(inflateSync(Buffer.from(f[1] ?? "", "latin1")).toString("latin1"));
    } catch {
      /* flux binaire : ignoré */
    }
  }
  return flux.join("\n");
}
const poppler =
  spawnSync("pdftoppm", ["-v"]).error === undefined &&
  spawnSync("pdftotext", ["-v"]).error === undefined;
const zbar = spawnSync("zbarimg", ["--version"]).error === undefined;

describe("le format A5 s'ajoute au gabarit sans toucher à l'A4", () => {
  it("A5 = 148 × 210 mm, avec fond perdu 151 × 213 mm ; A4 inchangé", () => {
    expect(PAGE_A5_MM.bureau).toEqual([148, 210]);
    expect(PAGE_A5_MM.imprimeur).toEqual([151, 213]);
    expect(TAILLE_FICHE_A5[0]).toBeCloseTo(148 * PT, 2);
    expect(TAILLE_FICHE_A5_IMPRIMEUR[1]).toBeCloseTo(213 * PT, 2);
    expect(taillePage("imprimeur")).toEqual(TAILLE_FICHE_IMPRIMEUR);
    expect(taillePage("bureau", "A4")[1]).toBeCloseTo(297 * PT, 1);
    expect(taillePage("bureau", "A5")).toEqual(TAILLE_FICHE_A5);
    expect(FP).toBe(1.5);
  });
  it("nom de fichier : le format A5 est dans le nom", () => {
    expect(nomFichierFiche("prochaine-etape", "imprimeur", "A5")).toBe(
      "fiche-prochaine-etape-axion-ia-com-A5-imprimeur.pdf",
    );
    const r = reponseFichePdf(Buffer.from("%PDF-"), "prochaine-etape", true, "bureau", "A5");
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="fiche-prochaine-etape-axion-ia-com-A5-bureau.pdf"',
    );
    expect(nomFichierFiche("services", "bureau")).toBe("fiche-services-axion-ia-com-A4-bureau.pdf");
  });
});

describe.each(FICHES)("%s : le PDF", (cle, f, dims) => {
  for (const sortie of SORTIES)
    it(`${sortie} : une page aux dimensions exactes (MediaBox), même avec un nom très long`, async () => {
      for (const id of [ID, LONG]) {
        const b = await rendreFichePdf(modele(f, id), sortie);
        expect(b.subarray(0, 4).toString()).toBe("%PDF");
        expect(nbPages(b)).toBe(1);
        const [w, h] = boite(b);
        expect(w).toBeCloseTo(dims[sortie][0] * PT, 1);
        expect(h).toBeCloseTo(dims[sortie][1] * PT, 1);
      }
    });
  it("aucune taille de texte sous 8 pt ; polices incorporées, aucune image matricielle", async () => {
    for (const sortie of SORTIES) {
      const tout = contenu(await rendreFichePdf(modele(f), sortie));
      const tailles = [...tout.matchAll(/\/F\d+ ([\d.]+) Tf/g)].map((x) => Number(x[1]));
      expect(tailles.length).toBeGreaterThan(10);
      expect(Math.min(...tailles)).toBeGreaterThanOrEqual(8);
      expect(tout).not.toMatch(/\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode/);
      exigerPolicesIncorporees(await rendreFichePdf(modele(f), sortie));
      exigerPagesMm(await rendreFichePdf(modele(f), sortie), [...dims[sortie]], 1);
    }
  });
  it.skipIf(!poppler)(
    "imprimeur : tout mot reste à BORD_IMPRIMEUR (5,5 mm) au moins du bord de la page",
    async () => {
      for (const id of [ID, LONG]) {
        const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
        try {
          writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(modele(f, id), "imprimeur"));
          const bbox = execFileSync("pdftotext", ["-bbox", join(dossier, "f.pdf"), "-"]).toString();
          const W = dims.imprimeur[0] * PT;
          const H = dims.imprimeur[1] * PT;
          const mots = [
            ...bbox.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g),
          ];
          expect(mots.length).toBeGreaterThan(40);
          const bord = 5.5 * PT - 0.5;
          for (const [, x0, y0, x1, y1] of mots) {
            expect(Number(x0)).toBeGreaterThanOrEqual(bord);
            expect(Number(y0)).toBeGreaterThanOrEqual(bord);
            expect(Number(x1)).toBeLessThanOrEqual(W - bord);
            expect(Number(y1)).toBeLessThanOrEqual(H - bord);
          }
        } finally {
          rmSync(dossier, { recursive: true, force: true });
        }
      }
    },
    60_000,
  );
  it.skipIf(!poppler)(
    "le texte imprimé porte la mention, le statut et la mission, et aucun mot interdit",
    async () => {
      for (const id of [ID, LONG]) {
        const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
        try {
          writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(modele(f, id), "bureau"));
          const txt = execFileSync("pdftotext", [join(dossier, "f.pdf"), "-"])
            .toString()
            .replace(/\s+/g, " ");
          expect(txt).toContain("Collaboratrice Axion-IA.com");
          expect(txt).toContain(PHRASE_STATUT);
          expect(txt).toContain(PHRASE_MISSION);
          expect(txt).toContain("AXION IA SAS");
          expect(txt).not.toMatch(
            /apporteu|indépendan|freelance|prix ferme|Grenoble|générée par IA/i,
          );
          expect(txt).not.toContain("!");
          const sansSociale = txt.replace(/AXION IA SAS/g, "").replace(/axion-ia\.com/gi, "");
          expect(sansSociale).not.toMatch(/Axion-IA\b/i);
          if (cle === "prochaine-etape") expect(txt).not.toMatch(/€/);
        } finally {
          rmSync(dossier, { recursive: true, force: true });
        }
      }
    },
    60_000,
  );
  it.skipIf(!poppler || !zbar)(
    "le QR rendu se DÉCODE et mène à /c/<code> (les deux sorties)",
    async () => {
      for (const sortie of SORTIES) {
        const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
        try {
          writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(modele(f), sortie));
          execFileSync("pdftoppm", [
            "-r",
            "300",
            "-png",
            "-singlefile",
            join(dossier, "f.pdf"),
            join(dossier, "p"),
          ]);
          const lu = spawnSync(
            "zbarimg",
            ["-q", "--raw", "-Sdisable", "-Sqrcode.enable", join(dossier, "p.png")],
            { encoding: "utf8" },
          );
          expect(lu.stdout.trim()).toBe(URL_QR);
        } finally {
          rmSync(dossier, { recursive: true, force: true });
        }
      }
    },
    60_000,
  );
});

describe("S10 : phrase du QR et fond perdu", () => {
  it("page en ligne : la phrase de S10 ; page éteinte : le repli commun", () => {
    expect(modele(ficheProchaineEtape).phraseQr).toBe(
      "Scannez le code : vous arrivez sur ma page web, d’où vous réservez votre premier échange gratuit.",
    );
    expect(modele(ficheProchaineEtape, ID, true).phraseQr).toBe(
      "Scannez le code pour réserver sur axion-ia.com.",
    );
  });
  it("S07 garde la phrase commune (pas de phrase propre)", () => {
    expect(modele(ficheMiseEnPlace).phraseQr).toContain("sur ma page web, d’où vous réservez.");
  });
  it.skipIf(!poppler)(
    "imprimeur : aucun pixel blanc pur sur les 1,5 mm de bord (A5 comme A4)",
    async () => {
      for (const [, f] of FICHES) {
        const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
        try {
          writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(modele(f), "imprimeur"));
          const ppm = execFileSync(
            "pdftoppm",
            ["-r", "100", "-singlefile", join(dossier, "f.pdf")],
            { maxBuffer: 256 * 1024 * 1024 },
          );
          const e = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 40).toString("latin1"));
          const w = Number(e?.[1]);
          const h = Number(e?.[2]);
          const donnees = ppm.subarray(ppm.length - w * h * 3);
          const bande = Math.floor((FP * 100) / 25.4) - 1;
          let blancs = 0;
          for (let y = 0; y < h - 1; y++)
            for (let x = 0; x < w - 1; x++) {
              if (x >= bande && x < w - bande && y >= bande && y < h - bande) {
                x = w - bande - 1;
                continue;
              }
              const i = (y * w + x) * 3;
              if (donnees[i] === 255 && donnees[i + 1] === 255 && donnees[i + 2] === 255) blancs++;
            }
          expect(blancs).toBe(0);
        } finally {
          rmSync(dossier, { recursive: true, force: true });
        }
      }
    },
    60_000,
  );
  it("le gabarit ne perd pas la règle des 8 pt : aucune taille de police sous 8 dans la source", () => {
    const src = readFileSync(join(__dirname, "../fiche-prospect-pdf.tsx"), "utf8");
    expect(src).not.toMatch(/fontSize: [1-7](?:\.\d+)?[,\s}]/);
  });
});
