// @vitest-environment node
// P-images-5 : doublons et orphelines de la banque d'images. Rapport seulement.
import { mkdir, mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import { distanceHamming, rapportDoublons, referencesDuCode, trouverOrphelines } from "../doublons";
import { lireInstantane, tacheControleImages } from "../tache";

/** Motif non uniforme : des bandes dont la luminosité dépend de `phase`. */
async function motif(phase: number, cote = 128): Promise<Buffer> {
  const octets = Buffer.alloc(cote * cote * 3);
  for (let y = 0; y < cote; y++)
    for (let x = 0; x < cote; x++)
      octets.fill(
        Math.round(127 + 120 * Math.sin((x / cote) * 9 + (y / cote) * 4 + phase)),
        (y * cote + x) * 3,
        (y * cote + x) * 3 + 3,
      );
  return sharp(octets, { raw: { width: cote, height: cote, channels: 3 } })
    .png()
    .toBuffer();
}

async function banque(fichiers: Record<string, Buffer>): Promise<string> {
  const racine = await mkdtemp(join(tmpdir(), "banque-"));
  await mkdir(join(racine, "public", "illustrations"), { recursive: true });
  await mkdir(join(racine, "src"));
  for (const [nom, o] of Object.entries(fichiers))
    await writeFile(join(racine, "public", "illustrations", nom), o);
  return racine;
}

describe("doublons de la banque d'images", () => {
  it("deux fichiers identiques : un groupe ; rien n'est supprimé", async () => {
    const a = await motif(0);
    const racine = await banque({ "a.png": a, "b.png": a });
    const r = await rapportDoublons(join(racine, "public"), "illustrations", new Set(["a.png"]));
    expect(r.fichiers).toBe(2);
    expect(r.groupes).toEqual([
      { type: "exact", chemins: ["/illustrations/a.png", "/illustrations/b.png"] },
    ]);
    expect(r.orphelines).toEqual(["/illustrations/b.png"]);
    expect(await readdir(join(racine, "public", "illustrations"))).toHaveLength(2);
  });

  it("image recadrée proche : signalée ; image différente : non", async () => {
    const a = await motif(0);
    const recadree = await sharp(a)
      .extract({ left: 2, top: 2, width: 124, height: 124 })
      .png()
      .toBuffer();
    const racine = await banque({ "a.png": a, "r.png": recadree, "z.png": await motif(3) });
    const r = await rapportDoublons(join(racine, "public"), "illustrations", new Set());
    expect(r.groupes).toEqual([
      { type: "perceptuel", chemins: ["/illustrations/a.png", "/illustrations/r.png"] },
    ]);
  });

  it("deux aplats de couleurs différentes ne sont pas des doublons", async () => {
    const aplat = (r: number) =>
      sharp({ create: { width: 32, height: 32, channels: 3, background: { r, g: 9, b: 9 } } })
        .png()
        .toBuffer();
    const racine = await banque({ "a.png": await aplat(10), "b.png": await aplat(240) });
    const r = await rapportDoublons(join(racine, "public"), "illustrations", new Set());
    expect(r.groupes).toEqual([]);
  });

  it("distance de Hamming", () => {
    expect(distanceHamming("ff", "ff")).toBe(0);
    expect(distanceHamming("0f", "00")).toBe(4);
  });
});

describe("chemins composés", () => {
  it("`/illustrations/${x}.png` couvre son dossier, pas les sous-dossiers", async () => {
    const racine = await banque({ "compose.png": await motif(0) });
    await writeFile(
      join(racine, "src", "y.ts"),
      "export const y = (s: string) => `/illustrations/comp${s}.png`;",
    );
    const code = await referencesDuCode([join(racine, "src")]);
    const chemins = ["/illustrations/compose.png", "/illustrations/comp/a.png"];
    expect(
      trouverOrphelines(
        chemins.map((chemin) => ({ chemin, exacte: chemin, perceptuelle: null })),
        code.noms,
        code.motifs,
      ),
    ).toEqual(["/illustrations/comp/a.png"]);
  });
});

const PLAN = `<urlset><url><loc>https://axion-ia.com/fr/blog/a</loc><image:image><image:loc>https://axion-ia.com/illustrations/plan.png</image:loc></image:image></url></urlset>`;
const HTML = `<html><head></head><body><img src="/_next/image?url=%2Fillustrations%2Fpage.png&w=640" alt="x"></body></html>`;

async function passage(env: Record<string, string>, precedent: unknown = null, racine?: string) {
  const upsert = vi.fn().mockResolvedValue({});
  const r =
    racine ??
    (await banque({
      "plan.png": await motif(0),
      "page.png": await motif(1.5),
      "code.png": await motif(3),
      "seule.png": await motif(4.5),
    }));
  await writeFile(join(r, "src", "x.ts"), 'export const x = "/illustrations/code.png";').catch(
    () => {},
  );
  await tacheControleImages({
    prisma: {
      siteRoute: { findMany: vi.fn().mockResolvedValue([{ pathRendered: "/fr/blog/a" }]) },
      contentGenConfig: {
        upsert,
        findUnique: vi.fn().mockResolvedValue(precedent ? { value: precedent } : null),
      },
    } as never,
    env: { CONTROLE_IMAGES_ENABLED: "true", ...env },
    attendre: async () => {},
    statut: async () => 200,
    lireTexte: async (u) => (u.endsWith(".xml") ? PLAN : HTML),
    banque: { racinePublic: join(r, "public"), code: [join(r, "src")] },
  });
  return upsert.mock.calls[0]![0].create.value as Record<string, unknown>;
}

const relu = (valeur: unknown) =>
  lireInstantane({
    contentGenConfig: { findUnique: vi.fn().mockResolvedValue({ value: valeur }) },
  } as never);

describe("tâche controle-images : rapport des doublons", () => {
  it("image citée par un plan, une page ou le code : jamais orpheline", async () => {
    const v = await passage({ IMAGES_DOUBLONS_ENABLED: "true" });
    const i = await relu(v);
    expect(i?.doublons?.fichiers).toBe(4);
    expect(i?.doublons?.orphelines).toEqual(["/illustrations/seule.png"]);
    expect(i?.doublons?.totalOrphelines).toBe(1);
  });

  it("éteint par défaut : la banque n'est pas lue, aucun rapport", async () => {
    for (const v of [undefined, "1", "TRUE"]) {
      // Une banque inexistante : la lire ne changerait rien, on prouve aussi l'absence du champ
      // quand la banque existe et qu'un ancien rapport traîne.
      const valeur = await passage(v ? { IMAGES_DOUBLONS_ENABLED: v } : {});
      expect(valeur).not.toHaveProperty("doublons");
    }
  });

  it("banque illisible : indisponible, jamais un zéro ; l'ancien rapport est gardé", async () => {
    const vide = await mkdtemp(join(tmpdir(), "sans-banque-"));
    const sans = await passage({ IMAGES_DOUBLONS_ENABLED: "true" }, null, vide);
    expect(sans).not.toHaveProperty("doublons");
    const avec = await passage({ IMAGES_DOUBLONS_ENABLED: "true" });
    expect(avec["doublons"]).toBeDefined();
    const garde = await passage({ IMAGES_DOUBLONS_ENABLED: "true" }, avec, vide);
    expect(garde["doublons"]).toEqual(avec["doublons"]);
  });
});
