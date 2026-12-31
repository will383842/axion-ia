/** Analyse unique des fichiers déjà reçus : elle note, elle ne touche à rien. */
import { mkdtemp, mkdir, readFile, rm, writeFile, utimes, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  journal: [] as Array<Record<string, unknown>>,
  verdict: new Map<string, { issue: string; signature?: string; raison?: string }>(),
  version: { moteur: "1", signaturesLe: new Date() } as unknown,
  pieces: [] as Array<{ id: string; cleStockage: string }>,
  stockees: [] as Array<{ pieceId: string }>,
  cvEnregistres: 0,
  stockageEnPanne: false,
}));

type Filtre = Record<string, unknown>;
const correspond = (l: Record<string, unknown>, where: Filtre = {}): boolean =>
  Object.entries(where).every(([k, v]) =>
    v && typeof v === "object" && "in" in v
      ? (v as { in: unknown[] }).in.includes(l[k])
      : l[k] === v,
  );

vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        h.journal.push({ createdAt: new Date(), ...data });
        return data;
      },
      findFirst: async ({ where }: { where: Filtre }) =>
        h.journal.find((l) => correspond(l, where)) ?? null,
      findMany: async ({ where }: { where: Filtre }) =>
        h.journal.filter((l) => correspond(l, where)),
    },
    submissionAttachment: { findMany: async () => h.pieces },
    pieceApporteurContenu: {
      findMany: async () => h.stockees,
      findUnique: async () => ({ octets: Buffer.from("piece-stockee") }),
    },
    apporteurChangementIbanRib: { findMany: async () => [] },
    apporteurFactureRecue: { findMany: async () => [] },
    trainerDocumentContenu: { findMany: async () => [] },
    opcoSuiviMessage: { findMany: async () => [] },
    jobApplication: { findFirst: async () => null, count: async () => h.cvEnregistres },
    customerReview: { findFirst: async () => null },
    collaboratorReview: { findFirst: async () => null },
    teamMember: {
      findFirst: async ({ where }: { where: { photoStoragePath: { contains: string } } }) =>
        where.photoStoragePath.contains === "/equipe-photos/u2/" ? { id: "membre-2" } : null,
    },
    pieceApporteur: { findUnique: async () => ({ apporteurId: "apporteur-1" }) },
  },
}));
vi.mock("@/features/apporteurs-reseau/pieces-chiffrement", () => ({
  lireContenuPiece: (o: Buffer) => o,
}));
vi.mock("@/lib/r2-storage", () => ({
  fluxTelechargementR2: async (cle: string) => {
    if (h.stockageEnPanne) throw new Error("stockage en panne");
    return new Response(Buffer.from(cle)).body as ReadableStream;
  },
  getObjectBufferR2: async () => null,
}));
async function lire(flux: AsyncIterable<Uint8Array>): Promise<string> {
  const blocs: Uint8Array[] = [];
  for await (const b of flux) blocs.push(b);
  return Buffer.concat(blocs).toString();
}
const rendre = (texte: string) => h.verdict.get(texte) ?? { issue: "sain" };
vi.mock("@/server/careers/clamav", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/careers/clamav")>()),
  versionAntivirus: async () => h.version,
  analyserFlux: async (f: AsyncIterable<Uint8Array>) => rendre(await lire(f)),
  analyserOctets: async (o: Uint8Array) => rendre(Buffer.from(o).toString()),
}));

import { lireBilanAnalyse, lireDernierPassage, passerAnalyseAnciens } from "../analyse-anciens";
import { fichierNoteInfecte } from "../marques-analyse";

let base: string;
const ancien = new Date(Date.now() - 86_400_000);
async function deposer(relatif: string, contenu: string) {
  const chemin = join(base, relatif);
  await mkdir(join(chemin, ".."), { recursive: true });
  await writeFile(chemin, contenu);
  await utimes(chemin, ancien, ancien);
  return chemin;
}
const inventaire = async () => (await readdir(base, { recursive: true })).sort();

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "anciens-"));
});
afterAll(async () => rm(base, { recursive: true, force: true }));
beforeEach(async () => {
  h.journal.length = 0;
  h.verdict.clear();
  h.pieces = [];
  h.stockees = [];
  h.cvEnregistres = 0;
  h.stockageEnPanne = false;
  h.version = { moteur: "1", signaturesLe: new Date() };
  await rm(base, { recursive: true, force: true });
  await mkdir(base);
  vi.stubEnv("CV_STORAGE_PATH", base);
  vi.stubEnv("ANALYSE_ANCIENS_FICHIERS_ENABLED", "true");
});

const passer = () => passerAnalyseAnciens({ pauseMs: 0 });

describe("analyse des anciens fichiers", () => {
  it("éteinte : rien n'est lu ni noté", async () => {
    vi.stubEnv("ANALYSE_ANCIENS_FICHIERS_ENABLED", "");
    await deposer("a/cv.pdf", "un");
    expect(await passer()).toBeNull();
    expect(h.journal).toHaveLength(0);
  });

  it("antivirus sans réponse : rien n'est noté", async () => {
    h.version = null;
    await deposer("a/cv.pdf", "un");
    await passer();
    expect(h.journal).toHaveLength(0);
  });

  it("panne en cours d'analyse : le passage s'arrête, les autres fichiers ne sont pas clos", async () => {
    for (let i = 0; i < 12; i++) {
      await deposer(`cv/${i}/cv.pdf`, `muet-${i}`);
      h.verdict.set(`muet-${i}`, { issue: "indisponible", raison: "délai dépassé" });
    }
    for (let p = 0; p < 3; p++) {
      expect(await passerAnalyseAnciens({ pauseMs: 0 })).toMatchObject({ traites: 3 });
    }
    // La panne finie, les fichiers jamais clos sont relus.
    h.verdict.clear();
    await passerAnalyseAnciens({ pauseMs: 0 });
    expect(await lireBilanAnalyse()).toMatchObject({ sains: 12, aRevoir: 0 });
  });

  it("note sain, infecté, à revoir, et ne touche à aucun fichier", async () => {
    const sain = await deposer("a/cv.pdf", "propre");
    const infecte = await deposer("b/cv.pdf", "virus");
    await deposer("c/cv.pdf", "silence");
    await deposer("videos/x/y.part", "en cours");
    h.verdict.set("virus", { issue: "infecte", signature: "Essai" });
    h.verdict.set("silence", { issue: "indisponible", raison: "délai dépassé" });
    const avant = await inventaire();
    await passer();
    expect(await inventaire()).toEqual(avant);
    expect(await readFile(infecte, "utf8")).toBe("virus");
    expect(await lireBilanAnalyse()).toMatchObject({ analyses: 3, infectes: 1, aRevoir: 1 });
    expect(await fichierNoteInfecte(infecte)).toBe(true);
    expect(await fichierNoteInfecte(sain)).toBe(false);
  });

  it("reprend où elle s'est arrêtée, sans refaire ce qui a un verdict", async () => {
    await deposer("a/1.pdf", "un");
    await deposer("b/2.pdf", "deux");
    await passerAnalyseAnciens({ pauseMs: 0, maximum: 1 });
    expect((await lireBilanAnalyse()).analyses).toBe(1);
    await passer();
    await passer();
    expect((await lireBilanAnalyse()).analyses).toBe(2);
    expect(h.journal.filter((l) => l["action"] === "securite.analyse_anciens.sain")).toHaveLength(
      2,
    );
  });

  it("un fichier arrivé après le début n'est pas « ancien »", async () => {
    await deposer("a/1.pdf", "un");
    await passer();
    const neuf = await deposer("n/2.pdf", "deux");
    await utimes(neuf, new Date(Date.now() + 60_000), new Date(Date.now() + 60_000));
    await passer();
    expect((await lireBilanAnalyse()).analyses).toBe(1);
  });

  it("un fichier au-delà de la taille sûre n'est jamais noté sain", async () => {
    vi.stubEnv("ANTIVIRUS_TAILLE_SURE_MO", "1");
    await deposer("a/gros.bin", "x".repeat(2 * 1024 * 1024));
    await passer();
    expect(await lireBilanAnalyse()).toMatchObject({ aRevoir: 1, sains: 0 });
  });

  it("liste les fichiers à revoir, avec leur dossier", async () => {
    await deposer("equipe-photos/u2/original.jpg", "silence");
    h.stockees = [{ pieceId: "22222222-2222-4222-8222-222222222222" }];
    h.verdict.set("silence", { issue: "indisponible", raison: "délai dépassé" });
    h.verdict.set("piece-stockee", { issue: "indisponible", raison: "size limit exceeded" });
    await passer();
    const { aRevoirListe } = await lireBilanAnalyse();
    expect(aRevoirListe).toEqual(
      expect.arrayContaining([
        {
          nature: "CV ou photo",
          raison: "sans réponse",
          dossier: { type: "TeamMember", id: "membre-2" },
        },
        {
          nature: "pièce d'apporteur",
          raison: "trop gros",
          dossier: { type: "Apporteur", id: "apporteur-1" },
        },
      ]),
    );
    expect(aRevoirListe).toHaveLength(2);
  });

  it("pièce de message infectée : notée bloquée ; pièce enregistrée en base : marquée infectée", async () => {
    h.pieces = [{ id: "11111111-1111-4111-8111-111111111111", cleStockage: "cle-virus" }];
    h.stockees = [{ pieceId: "22222222-2222-4222-8222-222222222222" }];
    h.verdict.set("cle-virus", { issue: "infecte", signature: "Essai" });
    h.verdict.set("piece-stockee", { issue: "infecte", signature: "Essai" });
    await passer();
    expect(await lireBilanAnalyse()).toMatchObject({ analyses: 2, infectes: 2 });
    expect(
      h.journal.filter((l) => l["action"] === "securite.fichier.controle_infecte"),
    ).toHaveLength(1);
  });

  it("dossier absent : le passage le dit, au lieu d'un zéro sans preuve", async () => {
    await rm(base, { recursive: true, force: true });
    await passer();
    expect(await lireDernierPassage()).toMatchObject({ illisibles: ["dossier des candidatures"] });
  });

  it("dossier vide alors que des CV sont enregistrés : signalé", async () => {
    h.cvEnregistres = 4;
    await passer();
    expect(await lireDernierPassage()).toMatchObject({ illisibles: ["dossier des candidatures"] });
  });

  it("stockage distant en panne : les pièces sautées restent visibles", async () => {
    h.stockageEnPanne = true;
    h.pieces = [{ id: "11111111-1111-4111-8111-111111111111", cleStockage: "cle" }];
    await passer();
    expect(await lireDernierPassage()).toMatchObject({ restants: 1, nonLus: 1, illisibles: [] });
  });

  it("passage complet : rien de restant, rien d'illisible", async () => {
    await deposer("a/1.pdf", "un");
    await passer();
    expect(await lireDernierPassage()).toMatchObject({ restants: 0, nonLus: 0, illisibles: [] });
  });
});
