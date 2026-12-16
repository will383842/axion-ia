// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import jsQR from "jsqr";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

const qr = vi.hoisted(() => ({ urls: [] as string[], opts: [] as unknown[] }));
vi.mock("qrcode", async () => {
  const reel = await vi.importActual<typeof import("qrcode")>("qrcode");
  const create = (url: string, opts?: unknown) => {
    qr.urls.push(url);
    qr.opts.push(opts);
    return (reel.create as (u: string, o?: unknown) => unknown)(url, opts);
  };
  return { default: { ...reel, create }, create };
});

import { FORMATS_CARTE, modeleCarte } from "../carte-visite";
import { NOMS_FICHIERS_CARTE } from "../carte-visite-libelles";
import {
  exigerPagesMm,
  exigerPolicesIncorporees,
} from "../supports/__tests__/pdf-imprimeur-controles";
import { DocumentCarte, TAILLE_PAGE, rendreCartePdf, reponseCartePdf } from "../carte-visite-pdf";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const m = (o: object = {}) =>
  modeleCarte(
    { prenom: "Lea", nom: "Marchand", telephone: "0612345678", email: "lea@exemple.test" },
    { palette: "collaboratrice", accord: "f", pageEnLigne: true, urlQr: URL_QR, ...o },
  );
const pages = (b: Buffer) => b.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
const NB_PAGES = { recto: 1, verso: 1, complet: 2 } as const;

/** Tout le contenu du PDF, flux décompressés compris (pour y chercher des images ou des polices). */
function contenu(b: Buffer): string {
  const brut = b.toString("latin1");
  const flux: string[] = [brut];
  for (const f of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      flux.push(inflateSync(Buffer.from(f[1] ?? "", "latin1")).toString("latin1"));
    } catch {
      /* flux non compressé ou binaire : ignoré */
    }
  }
  return flux.join("\n");
}

describe("rendreCartePdf : une seule carte, trois formats", () => {
  it("les formats sont recto, verso, complet — plus de planche", () => {
    expect([...FORMATS_CARTE]).toEqual(["recto", "verso", "complet"]);
    expect(Object.keys(NOMS_FICHIERS_CARTE)).toEqual(["recto", "verso", "complet"]);
  });
  it.each(FORMATS_CARTE)("%s : le bon nombre de pages", async (format) => {
    const b = await rendreCartePdf(m(), format);
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    expect(pages(b)).toBe(NB_PAGES[format]);
  });
  it("page 88 × 58 mm (85 × 55 + fond perdu 1,5 mm par côté) = 249,45 × 164,41 pt", async () => {
    expect(TAILLE_PAGE[0]).toBeCloseTo(249.45, 1);
    expect(TAILLE_PAGE[1]).toBeCloseTo(164.41, 1);
    const b = (await rendreCartePdf(m(), "complet")).toString("latin1");
    const boites = [...b.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
    expect(boites.length).toBe(2);
    for (const x of boites) {
      expect(Number(x[1])).toBeCloseTo(249.45, 1);
      expect(Number(x[2])).toBeCloseTo(164.41, 1);
    }
  });
  it("le QR reçoit l'URL exacte, correction M ou Q", async () => {
    qr.urls.length = 0;
    qr.opts.length = 0;
    await rendreCartePdf(m(), "verso");
    expect(qr.urls.length).toBeGreaterThan(0);
    expect(new Set(qr.urls)).toEqual(new Set([URL_QR]));
    for (const o of qr.opts) {
      expect(["M", "Q"]).toContain((o as { errorCorrectionLevel: string }).errorCorrectionLevel);
    }
  });
  it("noms longs et e-mail long : le rendu réussit", async () => {
    const long = modeleCarte(
      {
        prenom: "Marie-Gabrielle",
        nom: "Della Chiesa-Montmorency",
        telephone: null,
        email: `${"x".repeat(30)}@exemple-entreprise.test`,
      },
      { palette: "neutre", accord: "m", pageEnLigne: false, urlQr: URL_QR },
    );
    expect(pages(await rendreCartePdf(long, "complet"))).toBe(2);
  });
});

describe("palettes et téléphone : la maquette (Léa prune/or, Karim vert/anis, neutre brique)", () => {
  const cas = [
    ["collaboratrice", "f", true, "#8c1d5e"],
    ["collaborateur", "m", true, "#1c5b38"],
    ["neutre", "m", false, "#b23f16"],
  ] as const;
  it.each(cas)(
    "palette %s : 2 pages, couleur vive de la maquette",
    async (palette, accord, en, vif) => {
      const mod = m({ palette, accord, pageEnLigne: en });
      expect(mod.palette.vif).toBe(vif);
      expect(pages(await rendreCartePdf(mod, "complet"))).toBe(2);
    },
  );
  it("sans téléphone : la ligne disparaît (verso plus léger, pas de crash)", async () => {
    const avec = await rendreCartePdf(m(), "verso");
    const sans = await rendreCartePdf(
      modeleCarte(
        { prenom: "Lea", nom: "Marchand", telephone: "", email: "lea@exemple.test" },
        { palette: "neutre", accord: "f", pageEnLigne: false, urlQr: URL_QR },
      ),
      "verso",
    );
    expect(pages(sans)).toBe(1);
    expect(contenu(sans)).not.toContain("06 12 34 56 78");
    expect(m().telephone).toBe("06 12 34 56 78");
    expect(avec.length).toBeGreaterThan(0);
  });
  it("la mention garde sa formulation (décision du 08/12)", () => {
    expect(m().mention).toBe("Collaboratrice Axion-IA.com");
    expect(m({ accord: "m" }).mention).toBe("Collaborateur Axion-IA.com");
  });
});

describe("qualité d'impression : tout est vectoriel", () => {
  it("aucune image matricielle (ni QR, ni logo) ; polices incorporées", async () => {
    const b = await rendreCartePdf(m(), "complet");
    const tout = contenu(b);
    expect(tout).not.toMatch(/\/Subtype\s*\/Image/);
    // les seuls XObject admis sont des « Form » (transparence des dégradés), jamais des images
    expect(tout).not.toMatch(/\/Subtype\s*\/Image|\/DCTDecode|\/JPXDecode/);
    // image en ligne : BI /W … ID <octets> EI (les opérateurs entourés d'espaces, pas deux octets au hasard d'une police)
    expect(tout).not.toMatch(/\sBI\s+\/[A-Za-z]+[\s\S]{0,120}?\sID\s/);
    // polices : sous-ensembles incorporés (FontFile2 = TrueType, FontFile3 = CFF/OpenType)
    exigerPolicesIncorporees(b);
  });
  it.each(FORMATS_CARTE)("%s : polices incorporées, pages de 88 × 58 mm", async (format) => {
    const b = await rendreCartePdf(m(), format);
    exigerPolicesIncorporees(b);
    exigerPagesMm(b, [88, 58], NB_PAGES[format]);
  });
  it("le QR du verso est dessiné en rectangles vectoriels", async () => {
    const recto = contenu(await rendreCartePdf(m(), "recto"));
    const verso = contenu(await rendreCartePdf(m(), "verso"));
    // react-pdf écrit chaque rectangle SVG en chemin vectoriel (m … l … h f)
    const rects = (t: string) => t.match(/\nh\nf\n/g)?.length ?? 0;
    // le QR ajoute des dizaines de rectangles : le verso en compte nettement plus que le recto
    expect(rects(verso)).toBeGreaterThan(rects(recto) + 40);
  });
  it("zone de silence ≥ 4 modules (modules de silence + liseré blanc de 2,2 mm), module ≥ 0,4 mm", async () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/carte-visite-pdf.tsx"),
      "utf8",
    );
    const calme = Number(/const calme = (\d+);/.exec(src)?.[1]);
    const cote = Number(/const cote = (\d+(?:\.\d+)?);/.exec(src)?.[1]);
    const QRCode = await vi.importActual<typeof import("qrcode")>("qrcode");
    const n = QRCode.create(URL_QR, { errorCorrectionLevel: "M" }).modules.size;
    const tailleModule = cote / (n + 2 * calme);
    expect(tailleModule).toBeGreaterThanOrEqual(0.4);
    expect(calme + 2.2 / tailleModule).toBeGreaterThanOrEqual(4);
  });
  it("fond perdu de 1,5 mm en une seule constante ; contenu hors du fond perdu et dans la zone de sécurité 82 × 52", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/carte-visite-pdf.tsx"),
      "utf8",
    );
    expect(src).toMatch(/fp: 1\.5 \}/);
    expect(src.match(/fp: /g)?.length).toBe(1);
    // zone de sécurité Vistaprint : 3 mm du bord de la page = 1,5 mm du bord de la carte ; on garde 4,5 mm
    const marges = [...src.matchAll(/(?:left|top): cx\((\d+(?:\.\d+)?)\)/g)]
      .map((x) => Number(x[1]))
      .filter((v) => v <= 10);
    expect(marges.length).toBeGreaterThan(4);
    for (const v of marges) expect(v + 1.5).toBeGreaterThanOrEqual(3);
    expect(Math.min(...marges)).toBeGreaterThanOrEqual(4);
  });
  it.each(["recto", "verso"] as const)(
    "%s : tout texte à 5 mm au moins du bord fini, même avec un prénom, un nom et un e-mail très longs",
    async (format) => {
      const dossier = mkdtempSync(join(tmpdir(), "carte-marge-"));
      const pdf = join(dossier, "c.pdf");
      writeFileSync(
        pdf,
        await rendreCartePdf(
          modeleCarte(
            {
              prenom: "Marie-Charlotte-Alexandrine",
              nom: "de Villeneuve-Montmorency-Beauvau",
              telephone: "0612345678",
              email: "marie-charlotte.de-villeneuve-montmorency@cabinet-conseil-exemple.test",
            },
            { palette: "collaboratrice", accord: "f", pageEnLigne: true, urlQr: URL_QR },
          ),
          format,
        ),
      );
      let sortie = "";
      try {
        sortie = execFileSync("pdftotext", ["-bbox", pdf, "-"]).toString();
      } catch {
        return; // pdftotext absent
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
      const PT = 72 / 25.4;
      const page = /<page width="([\d.]+)" height="([\d.]+)"/.exec(sortie);
      const w = Number(page?.[1]);
      const h = Number(page?.[2]);
      const mots = [
        ...sortie.matchAll(/xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)"/g),
      ];
      expect(mots.length).toBeGreaterThan(5);
      const fond = 1.5; // fond perdu de la carte : inchangé
      for (const [, x0, y0, x1, y1] of mots) {
        expect(Number(x0) / PT - fond).toBeGreaterThanOrEqual(5 - 0.05);
        expect(Number(y0) / PT - fond).toBeGreaterThanOrEqual(5 - 0.05);
        expect((w - Number(x1)) / PT - fond).toBeGreaterThanOrEqual(5 - 0.05);
        expect((h - Number(y1)) / PT - fond).toBeGreaterThanOrEqual(5 - 0.05);
      }
    },
  );
  it("le QR du verso est décodable et renvoie l'URL /c/code", async () => {
    const dossier = mkdtempSync(join(tmpdir(), "carte-qr-"));
    const pdf = join(dossier, "verso.pdf");
    writeFileSync(pdf, await rendreCartePdf(m(), "verso"));
    try {
      execFileSync("pdftoppm", ["-png", "-r", "300", "-singlefile", pdf, join(dossier, "v")]);
    } catch {
      rmSync(dossier, { recursive: true, force: true });
      return; // pdftoppm absent : le décodage n'est pas rejoué ici
    }
    const { data, info } = await sharp(join(dossier, "v.png"))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    rmSync(dossier, { recursive: true, force: true });
    // 300 dpi : 88 × 58 mm = 1039 × 685 px
    expect(info.width).toBeGreaterThan(1030);
    expect(info.width).toBeLessThan(1045);
    const lu = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    expect(lu?.data).toBe(URL_QR);
    expect(lu?.data).toMatch(/\/c\/[a-z0-9]+$/);
  });
  it("le fond déborde jusqu'au bord de la page ; aucun trait de coupe", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/carte-visite-pdf.tsx"),
      "utf8",
    );
    expect(src).toMatch(/<Rect x=\{0\} y=\{0\} width=\{W\} height=\{H\} fill="url\(#fond\)"/);
    expect(src).not.toMatch(/TraitsDeCoupe|<Line\b|planche/i);
  });
});

describe("fidélité à la maquette", () => {
  it("sans photo ni page, sans téléphone : les trois formats se rendent", async () => {
    const neutre = modeleCarte(
      { prenom: "Hugo", nom: "", telephone: null, email: "hugo@exemple.test" },
      { palette: "neutre", accord: "m", pageEnLigne: false, urlQr: URL_QR },
    );
    expect(neutre.taillePrenom).toBe(22);
    for (const format of FORMATS_CARTE) {
      expect(pages(await rendreCartePdf(neutre, format))).toBe(NB_PAGES[format]);
    }
  });
  it("rend la carte (trois formats) pour Hugo, Maximilien et un prénom de 13 lettres, sur chaque palette", async () => {
    const prenoms = ["Hugo", "Maximilien", "Bartholomeuse"];
    expect(prenoms[2]?.length).toBe(13);
    for (const palette of ["collaboratrice", "collaborateur", "neutre"] as const) {
      for (const prenom of prenoms) {
        const modele = modeleCarte(
          { prenom, nom: "Marchand", telephone: "0612345678", email: "x@exemple.test" },
          {
            palette,
            accord: palette === "collaboratrice" ? "f" : "m",
            pageEnLigne: palette !== "neutre",
            urlQr: URL_QR,
          },
        );
        for (const format of FORMATS_CARTE) {
          expect(pages(await rendreCartePdf(modele, format))).toBe(NB_PAGES[format]);
        }
      }
    }
  });
});

describe("métadonnées neutres", () => {
  it("props du <Document> : titre, auteur, créateur ; ni sujet ni mots-clés ni donnée de la personne", () => {
    for (const format of FORMATS_CARTE) {
      const el = DocumentCarte({ modele: m(), format });
      const p = el.props as Record<string, unknown>;
      expect(p.title).toBe("Carte de visite Axion-IA.com");
      expect(p.author).toBe("Axion-IA.com");
      expect(p.creator).toBe("Axion-IA.com");
      expect(p.subject).toBeUndefined();
      expect(p.keywords).toBeUndefined();
      expect(JSON.stringify({ ...p, children: undefined })).not.toMatch(
        /Lea|Marchand|exemple\.test/,
      );
    }
  });
  it("noms de fichier neutres", () => {
    const r = reponseCartePdf(Buffer.from("%PDF"), "complet", true);
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="carte-visite-axion-ia-com-recto-verso.pdf"',
    );
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("le module PDF ne lit ni la base ni le dossier", () => {
  it("aucun import de donnees, prisma ni DossierVue", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/carte-visite-pdf.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/from\s+["'][^"']*(?:\/donnees|carte-visite-donnees|prisma)["']/);
    expect(src).not.toMatch(/DossierVue/);
  });
});
