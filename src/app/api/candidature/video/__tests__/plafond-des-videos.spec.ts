// @vitest-environment node
/** Un fichier gardé après refus occupe toujours sa place : à plafond atteint, on refuse l'annonce. */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const racine = mkdtempSync(join(tmpdir(), "plafond-videos-"));
process.env.CV_STORAGE_PATH = racine;

const APP = "11111111-1111-4111-8111-111111111111";
const h = vi.hoisted(() => ({ lignes: [] as Array<{ id: string; statut: string }>, creees: 0 }));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    $executeRaw: async () => 0,
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    jobApplicationVideo: {
      findMany: async (a: { where: { statut?: string | { in: string[] } } }) => {
        const s = a.where.statut;
        if (typeof s === "string") return [];
        return h.lignes.filter((l) => !s || s.in.includes(l.statut));
      },
      create: async () => ({ id: `33333333-3333-4333-8333-33333333333${h.creees++}` }),
    },
  };
  return { prisma };
});
vi.mock("../_autorisation", () => ({
  candidatureDuJeton: async () => ({ ok: true, applicationId: APP }),
}));

import { POST } from "../route";

const id = (n: number) => `22222222-2222-4222-8222-22222222222${n}`;
const dossier = join(racine, "videos", APP);
const poser = (nom: string) => writeFileSync(join(dossier, nom), "x");
const annoncer = () =>
  POST(
    new Request("http://local/api/candidature/video", {
      method: "POST",
      body: JSON.stringify({ nom: "montage.mp4", taille: 1000 }),
    }) as never,
  );

beforeEach(() => {
  h.lignes = [];
  h.creees = 0;
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(dossier, { recursive: true });
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("plafond des vidéos d'une candidature", () => {
  it.each([
    [1, 2],
    [2, 1],
    [3, 0],
  ])("%i fichier(s) gardé(s) et %i vidéo(s) saine(s) : comptés à part, on reçoit", async (g, s) => {
    for (let n = 1; n <= g; n++) poser(id(n));
    h.lignes = Array.from({ length: s }, (_, i) => ({ id: id(5 + i), statut: "disponible" }));
    expect((await annoncer()).status).toBe(200);
  });

  it("trois vidéos saines : la quatrième est refusée", async () => {
    h.lignes = [1, 2, 3].map((n) => ({ id: id(n), statut: "disponible" }));
    const r = await annoncer();
    expect(r.status).toBe(422);
    expect((await r.json()).error).toContain("vidéos au maximum");
  });

  it("quatre fichiers gardés sans ligne : la nouvelle annonce est refusée, rien n'est effacé", async () => {
    [1, 2, 3, 4].forEach((n) => poser(id(n)));
    const r = await annoncer();
    expect(r.status).toBe(422);
    expect((await r.json()).error).toContain("page Contact");
    expect(h.creees).toBe(0);
    [1, 2, 3, 4].forEach((n) => expect(existsSync(join(dossier, id(n)))).toBe(true));
  });

  it("une vidéo avec sa ligne et son fichier ne compte qu'une fois", async () => {
    h.lignes = [{ id: id(1), statut: "disponible" }];
    poser(id(1));
    poser(id(2));
    expect((await annoncer()).status).toBe(200);
  });

  it("un envoi en cours (fichier partiel) ne compte que par sa ligne", async () => {
    h.lignes = [{ id: id(1), statut: "envoi" }];
    poser(`${id(1)}.part`);
    poser(`${id(9)}.part`);
    poser(id(2));
    expect((await annoncer()).status).toBe(200);
  });
});
