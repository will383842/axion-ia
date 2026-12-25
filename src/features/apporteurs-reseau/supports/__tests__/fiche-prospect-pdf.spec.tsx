// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PALETTES_CARTE } from "../../carte-visite-palettes";
import { ficheAudit } from "../fiches/audit";
import { ficheFormation } from "../fiches/formation";
import { ficheLoiIa } from "../fiches/loi-ia";
import { ficheServices } from "../fiches/services";
import {
  IDENTITE_FICHE,
  PALETTE_IMPRESSION,
  couleursFiche,
  modeleFiche,
  nomAffiche,
  versImpression,
} from "../modele-fiche";
import { exigerPolicesIncorporees } from "./pdf-imprimeur-controles";
import {
  BORD_IMPRIMEUR,
  ENCRE_QR,
  FP,
  MODULE_QR_MM,
  PAGE_A4_MM,
  SECU,
  SILENCE_QR_MM,
  TAILLE_FICHE,
  TAILLE_FICHE_IMPRIMEUR,
  geometrieQr,
  nomFichierFiche,
  rendreFichePdf,
  reponseFichePdf,
  sortieDe,
} from "../fiche-prospect-pdf";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const IDENTITES = {
  court: { prenom: "Léa", nom: "Roux", telephone: "0612345678", email: "lea@exemple.test" },
  long: {
    prenom: "Marie-Charlotte",
    nom: "de Villeneuve-Montmorency",
    telephone: "0612345678",
    email: "marie-charlotte.de-villeneuve-montmorency@cabinet-conseil-exemple.test",
  },
  sansTelephone: { prenom: "Camille", nom: "Durand", telephone: "", email: "camille@exemple.test" },
};
const PALETTES = [
  ["neutre", "m"],
  ["collaboratrice", "f"],
  ["collaborateur", "m"],
] as const;
const textes = () => [
  ficheServices(),
  ficheServices(),
  ficheFormation(),
  ficheAudit(),
  ficheLoiIa(),
];
const nbPages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
const PT = 72 / 25.4;
const SORTIES = ["imprimeur", "bureau"] as const;
const DIMENSIONS = { imprimeur: [213, 300], bureau: [210, 297] } as const;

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
const boite = (b: Buffer): [number, number] => {
  const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(b.toString("latin1"));
  return [Number(m?.[1]), Number(m?.[2])];
};
// Le gabarit est réparti en plusieurs fichiers (assemblage, briques, pages sur mesure) : les règles d'impression
// valent pour tout le code de rendu.
const FICHIERS_RENDU = [
  "../fiche-prospect-pdf.tsx",
  "../fiche-pdf-primitives.tsx",
  "../aide-memoire-pdf.tsx",
  ...readdirSync(join(__dirname, "../rendu"))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `../rendu/${f}`),
];
const SRC = FICHIERS_RENDU.map((f) => readFileSync(join(__dirname, f), "utf8")).join("\n");

describe("la fiche : une page, deux sorties, quelle que soit la personne", () => {
  it("constantes : fond perdu 1,5 mm, sécurité 4 mm, bord de contenu 5,5 mm", () => {
    expect([FP, SECU, BORD_IMPRIMEUR]).toEqual([1.5, 4, 5.5]);
    expect(PAGE_A4_MM.imprimeur).toEqual([213, 300]);
    expect(PAGE_A4_MM.bureau).toEqual([210, 297]);
  });
  it("A4 = 595,28 × 841,89 pt ; imprimeur = 213 × 300 mm", () => {
    expect(TAILLE_FICHE[0]).toBeCloseTo(595.28, 1);
    expect(TAILLE_FICHE[1]).toBeCloseTo(841.89, 1);
    expect(TAILLE_FICHE_IMPRIMEUR[0]).toBeCloseTo(213 * PT, 2);
    expect(TAILLE_FICHE_IMPRIMEUR[1]).toBeCloseTo(300 * PT, 2);
  });
  it("sortieDe : « imprimeur » sur demande exacte seulement, sinon « bureau »", () => {
    expect(sortieDe("imprimeur")).toBe("imprimeur");
    for (const v of [null, "", "bureau", "Imprimeur", "x"]) expect(sortieDe(v)).toBe("bureau");
  });
  for (const sortie of SORTIES)
    for (const [pal, accord] of PALETTES)
      for (const [nom, id] of Object.entries(IDENTITES))
        it(`${sortie} · ${pal} · ${nom} : un PDF d'une page aux dimensions exactes`, async () => {
          for (const t of textes()) {
            const b = await rendreFichePdf(
              modeleFiche(t, id, { palette: pal, accord, urlQr: URL_QR }),
              sortie,
            );
            expect(b.subarray(0, 4).toString()).toBe("%PDF");
            expect(nbPages(b)).toBe(1);
            const [w, h] = boite(b);
            expect(w).toBeCloseTo(DIMENSIONS[sortie][0] * PT, 1);
            expect(h).toBeCloseTo(DIMENSIONS[sortie][1] * PT, 1);
          }
        });
});

describe("impression : QR, tailles, fond perdu, palette", () => {
  it("QR : correction M, côté ≥ 22 mm, marge blanche ≥ 3,5 mm, module ≥ 0,4 mm, #14100e", () => {
    expect(MODULE_QR_MM).toBeGreaterThanOrEqual(0.4);
    expect(SILENCE_QR_MM).toBeGreaterThanOrEqual(3.5);
    expect(ENCRE_QR).toBe("#14100e");
    for (const url of [URL_QR, `${URL_QR}${"a".repeat(40)}`]) {
      const g = geometrieQr(url);
      expect(g.modules * MODULE_QR_MM).toBeGreaterThanOrEqual(22); // le code noir, marge exclue
      expect(SILENCE_QR_MM).toBeGreaterThanOrEqual(3.5);
      expect(g.cote).toBeCloseTo(g.modules * MODULE_QR_MM + 2 * SILENCE_QR_MM, 6);
    }
  });
  it("QR : le générateur reçoit l'adresse du modèle, en correction M (aucune adresse en dur)", async () => {
    const espion = vi.spyOn(QRCode, "create");
    try {
      const m = modeleFiche(ficheServices(), IDENTITES.court, {
        palette: "neutre",
        accord: "m",
        urlQr: URL_QR,
      });
      await rendreFichePdf(m, "imprimeur");
      expect(espion).toHaveBeenCalled();
      for (const [url, opts] of espion.mock.calls) {
        expect(url).toBe(URL_QR);
        expect(opts).toMatchObject({ errorCorrectionLevel: "M" });
      }
    } finally {
      espion.mockRestore();
    }
  });
  it("aucune taille de texte inférieure à 8 pt, dans les deux sorties", async () => {
    for (const t of textes())
      for (const sortie of SORTIES) {
        const b = await rendreFichePdf(
          modeleFiche(t, IDENTITES.court, { palette: "neutre", accord: "m", urlQr: URL_QR }),
          sortie,
        );
        const tailles = [...contenu(b).matchAll(/\/F\d+ ([\d.]+) Tf/g)].map((x) => Number(x[1]));
        expect(tailles.length).toBeGreaterThan(10);
        expect(Math.min(...tailles)).toBeGreaterThanOrEqual(8);
      }
  });
  it("sur fond foncé : mention, statut et libellé du QR à 9 pt gras au moins", () => {
    expect(SRC).toMatch(/fontSize: 9,\s*color: C\.papier,\s*marginTop: mm\(/);
    expect(SRC).toMatch(
      /const style = \{ fontFamily: F\.sans, fontWeight: GRAS, fontSize: 9, color: C\.papier \}/,
    );
    expect(SRC).not.toMatch(/fontSize: [1-7](?:\.\d+)?[,\s}]/);
  });
  it("le gabarit n'a ni ombre, ni trame de points", () => {
    expect(SRC).not.toMatch(/boxShadow|shadow|dotted|trame|<Pattern/i);
  });
  it("parité de la palette d'impression : trois oranges, appliqués au seul PDF", async () => {
    expect(PALETTE_IMPRESSION).toEqual({
      "#ff5a1f": "#f05a28",
      "#ff8a4c": "#f58b4f",
      "#ffb000": "#fdb515",
    });
    expect(versImpression("#FFB000")).toBe("#fdb515");
    expect(versImpression("#b23f16")).toBe("#b23f16");
    expect(IDENTITE_FICHE.braise).toBe("#ff5a1f"); // l'écran garde son code
    const en255 = (hex: string) =>
      [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");
    const m = modeleFiche(ficheServices(), IDENTITES.court, {
      palette: "neutre",
      accord: "m",
      urlQr: URL_QR,
    });
    const flux = contenu(await rendreFichePdf(m, "imprimeur"));
    const couleurs = new Set(
      [...flux.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) (?:rg|RG|sc|SC|scn|SCN)\b/g)].map((x) =>
        [x[1], x[2], x[3]].map((n) => Math.round(Number(n) * 255)).join(","),
      ),
    );
    for (const [ecran, imprime] of Object.entries(PALETTE_IMPRESSION)) {
      expect(couleurs.has(en255(ecran))).toBe(false);
      expect([ecran, couleurs.has(en255(imprime))]).toEqual([ecran, true]);
    }
  });
  it("le gabarit ne contient aucun code d'orange d'écran en dur", () => {
    for (const v of Object.keys(PALETTE_IMPRESSION)) expect(SRC.toLowerCase()).not.toContain(v);
  });

  const poppler =
    spawnSync("pdftoppm", ["-v"]).error === undefined &&
    spawnSync("pdftotext", ["-v"]).error === undefined;

  it.skipIf(!poppler)(
    "imprimeur : aucun pixel blanc pur sur les 1,5 mm de bord (le fond va jusqu'au bord de la page)",
    async () => {
      for (const t of textes())
        for (const pal of ["neutre", "collaboratrice"] as const) {
          const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
          try {
            const m = modeleFiche(t, IDENTITES.court, {
              palette: pal,
              accord: "f",
              urlQr: URL_QR,
            });
            writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(m, "imprimeur"));
            const ppm = execFileSync(
              "pdftoppm",
              ["-r", "100", "-singlefile", join(dossier, "f.pdf")],
              { maxBuffer: 256 * 1024 * 1024 },
            );
            const e = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 40).toString("latin1"));
            const w = Number(e?.[1]);
            const h = Number(e?.[2]);
            const donnees = ppm.subarray(ppm.length - w * h * 3);
            const bande = Math.floor((FP * 100) / 25.4) - 1; // un pixel de tolérance
            expect(bande).toBeGreaterThan(3);
            let blancs = 0;
            for (let y = 0; y < h; y++)
              for (let x = 0; x < w; x++) {
                if (x >= bande && x < w - bande && y >= bande && y < h - bande) {
                  x = w - bande - 1;
                  continue;
                }
                // Dernière colonne et dernière ligne : pixel partiel de la rastérisation (page non entière en px).
                if (x === w - 1 || y === h - 1) continue;
                const i = (y * w + x) * 3;
                if (donnees[i] === 255 && donnees[i + 1] === 255 && donnees[i + 2] === 255)
                  blancs++;
              }
            expect(blancs).toBe(0);
          } finally {
            rmSync(dossier, { recursive: true, force: true });
          }
        }
    },
    60_000,
  );
  const zbar = spawnSync("zbarimg", ["--version"]).error === undefined;
  it.skipIf(!poppler || !zbar)(
    "le QR rendu se DÉCODE et mène à /c/<code> (les deux sorties)",
    async () => {
      for (const sortie of ["bureau", "imprimeur"] as const) {
        const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
        try {
          const m = modeleFiche(ficheServices(), IDENTITES.court, {
            palette: "neutre",
            accord: "m",
            urlQr: URL_QR,
          });
          writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(m, sortie));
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
            {
              encoding: "utf8",
            },
          );
          expect(lu.stdout.trim()).toBe(URL_QR);
          expect(new URL(lu.stdout.trim()).pathname).toBe("/c/abcdefghjk");
        } finally {
          rmSync(dossier, { recursive: true, force: true });
        }
      }
    },
    60_000,
  );
  it.skipIf(!poppler)(
    "imprimeur : tout mot reste à BORD_IMPRIMEUR (5,5 mm) au moins du bord de la page",
    async () => {
      for (const t of textes()) {
        const dossier = mkdtempSync(join(tmpdir(), "fiche-"));
        try {
          const m = modeleFiche(t, IDENTITES.long, {
            palette: "neutre",
            accord: "m",
            urlQr: URL_QR,
          });
          writeFileSync(join(dossier, "f.pdf"), await rendreFichePdf(m, "imprimeur"));
          const bbox = execFileSync("pdftotext", ["-bbox", join(dossier, "f.pdf"), "-"]).toString();
          const [W, H] = TAILLE_FICHE_IMPRIMEUR;
          const mots = [
            ...bbox.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g),
          ];
          expect(mots.length).toBeGreaterThan(50);
          const bord = BORD_IMPRIMEUR * PT - 0.5; // tolérance d'un demi-point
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
});

describe("qualité d'impression : tout est vectoriel", () => {
  it("aucune image matricielle ; polices incorporées", async () => {
    const m = modeleFiche(ficheServices(), IDENTITES.court, {
      palette: "neutre",
      accord: "m",
      urlQr: URL_QR,
    });
    const b = await rendreFichePdf(m, "imprimeur");
    const tout = contenu(b);
    expect(tout).not.toMatch(/\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode/);
    exigerPolicesIncorporees(b);
  });
  it("le QR est dessiné en rectangles ; il encode urlCarte", async () => {
    const m = modeleFiche(ficheServices(), IDENTITES.court, {
      palette: "neutre",
      accord: "m",
      urlQr: URL_QR,
    });
    expect(m.urlQr).toBe(URL_QR);
    const tout = contenu(await rendreFichePdf(m, "bureau"));
    expect((tout.match(/\nh\nf\n/g) ?? []).length).toBeGreaterThan(60);
  });
});

describe("identité Axion-IA.com et palette de la personne", () => {
  it("l'identité est la même pour les trois palettes ; seuls les accents changent", () => {
    const [n, f, h] = (["neutre", "collaboratrice", "collaborateur"] as const).map(couleursFiche);
    expect(n?.contactTitre).toBe(IDENTITE_FICHE.papier);
    expect(n?.liseré).toBeNull();
    for (const c of [f, h]) expect(c?.liseré).toBe(c?.accent);
    expect(f?.accent).not.toBe(h?.accent);
    expect(f?.pastille).toBe(PALETTES_CARTE.collaboratrice.clair);
    expect(h?.pastille).toBe(PALETTES_CARTE.collaborateur.clair);
  });
  it("jetons d'identité : brique, mocha, ivoire, safran, jaune clair, braise", () => {
    expect(IDENTITE_FICHE).toMatchObject({
      brique: "#b23f16",
      mocha: "#2a2520",
      ivoire: "#faf8f3",
      safran: "#ffb000",
      miel: "#ffd27a",
      braise: "#ff5a1f",
    });
  });
  it("les couleurs de décor sont celles de globals.css ; aucun bleu", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8").toLowerCase();
    for (const v of [
      IDENTITE_FICHE.safran,
      IDENTITE_FICHE.miel,
      IDENTITE_FICHE.braise,
      IDENTITE_FICHE.mandarine,
    ])
      expect(css).toContain(v);
    expect(SRC).not.toMatch(/#1a4dd9|#0f3aae|#e8efff/i);
  });
  it("le gabarit ne recopie aucune couleur de palette de personne", () => {
    for (const v of ["#8c1d5e", "#1c5b38", "#d97bb0", "#6fbf8c", "#f6dcea", "#d9ecdf", "#e5a419"])
      expect(SRC.toLowerCase()).not.toContain(v);
  });
});

describe("le modèle ne reçoit que quatre champs de la personne", () => {
  it("nom : « Prénom NOM », deux lignes si très long, jamais tronqué", () => {
    expect(nomAffiche(IDENTITES.court)).toEqual({ lignes: ["Léa ROUX"], taille: 20 });
    const long = nomAffiche(IDENTITES.long);
    expect(long.lignes.length).toBe(2);
    expect(long.lignes.join(" ")).toBe("Marie-Charlotte DE VILLENEUVE-MONTMORENCY");
  });
  it("sans téléphone : aucune ligne de téléphone ; mention accordée « Collaboratrice »", () => {
    const m = modeleFiche(ficheServices(), IDENTITES.sansTelephone, {
      palette: "collaboratrice",
      accord: "f",
      urlQr: URL_QR,
    });
    expect(m.telephone).toBeNull();
    expect(m.mention).toBe("Collaboratrice Axion-IA.com");
    // `sansApporteur` est le nom du drapeau de la version client (2026-12-18) : on cherche dans les DONNÉES.
    expect(JSON.stringify({ ...m, sansApporteur: undefined })).not.toMatch(
      /siren|iban|adresse|apporteu|indépendan/i,
    );
  });
  it("la phrase du QR dit où l'on arrive : page en ligne ou accueil", () => {
    const base = { palette: "neutre", accord: "m", urlQr: URL_QR } as const;
    const en = modeleFiche(ficheServices(), IDENTITES.court, base);
    const hors = modeleFiche(ficheServices(), IDENTITES.court, { ...base, pageEnLigne: false });
    expect(en.phraseQr).toContain("sur ma page");
    expect(hors.phraseQr).toBe("Scannez le code pour réserver sur axion-ia.com.");
  });
});

describe("réponse HTTP", () => {
  it("nom de fichier neutre avec le format et la sortie, privé, non indexé", () => {
    expect(nomFichierFiche("journee-ia", "imprimeur")).toBe(
      "fiche-journee-ia-axion-ia-com-A4-imprimeur.pdf",
    );
    expect(nomFichierFiche("journee-ia", "bureau")).toBe(
      "fiche-journee-ia-axion-ia-com-A4-bureau.pdf",
    );
    const r = reponseFichePdf(Buffer.from("%PDF-"), "journee-ia", true, "imprimeur");
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="fiche-journee-ia-axion-ia-com-A4-imprimeur.pdf"',
    );
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });
});
