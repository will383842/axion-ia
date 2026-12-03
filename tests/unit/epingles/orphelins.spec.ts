import { mkdir, mkdtemp, readdir, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { retirerOrphelins, type ClientOrphelins } from "@/server/epingles/orphelins";
import { MARQUEUR_EPINGLE } from "@/server/image-bank/utils/paths";

/**
 * Lot S-7 : retrait des orphelins des épingles. Jamais automatique, essai par défaut, jamais un
 * fichier référencé, jamais une image d'une autre source.
 */
const JOUR = 86_400_000;
const MAINTENANT = new Date("2026-12-03T10:00:00Z");
const ANCIEN = new Date(MAINTENANT.getTime() - 40 * JOUR);
const RECENT = new Date(MAINTENANT.getTime() - 5 * JOUR);
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Asset = { id: string; sourceType: string; isActive: boolean; updatedAt: Date };
type Ligne = { id: string; imageAssetId: string; retireeLe: Date | null };

type RequeteAssets = {
  id?: { in: string[] };
  sourceType: string;
  isActive: boolean;
  updatedAt: { lt: Date };
};

function faux(assets: Asset[], lignes: Ligne[]) {
  const ecritures: string[] = [];
  const journal: Array<Record<string, unknown>> = [];
  const client = {
    imageAsset: {
      findMany: async ({ where }: { where: RequeteAssets }) =>
        assets.filter((a) => {
          if (where.id?.in) return where.id.in.includes(a.id);
          return (
            a.sourceType === where.sourceType &&
            a.isActive === where.isActive &&
            a.updatedAt < where.updatedAt.lt
          );
        }),
      delete: async ({ where }: { where: { id: string } }) => {
        ecritures.push(`imageAsset.delete:${where.id}`);
        if (lignes.some((l) => l.imageAssetId === where.id)) throw new Error("FK Restrict");
        assets.splice(
          assets.findIndex((a) => a.id === where.id),
          1,
        );
        return {};
      },
    },
    epingleSurPage: {
      count: async ({ where }: { where: { imageAssetId: string; retireeLe: null } }) =>
        lignes.filter((l) => l.imageAssetId === where.imageAssetId && l.retireeLe === null).length,
      deleteMany: async ({ where }: { where: { imageAssetId: string } }) => {
        ecritures.push(`epingleSurPage.deleteMany:${where.imageAssetId}`);
        const avant = lignes.length;
        for (let i = lignes.length - 1; i >= 0; i--)
          if (lignes[i]!.imageAssetId === where.imageAssetId) lignes.splice(i, 1);
        return { count: avant - lignes.length };
      },
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        journal.push(data);
        return data;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(client),
  };
  return { client: client as unknown as ClientOrphelins, ecritures, journal, assets, lignes };
}

let racine: string;
async function dossier(id: string, o: { marqueur?: boolean; age?: Date } = {}) {
  const d = join(racine, id);
  await mkdir(d, { recursive: true });
  await writeFile(join(d, "image-lg.webp"), "x");
  if (o.marqueur !== false) await writeFile(join(d, MARQUEUR_EPINGLE), "");
  if (o.age) await utimes(d, o.age, o.age);
  return d;
}

beforeEach(async () => {
  racine = await mkdtemp(join(tmpdir(), "orph-"));
});
afterEach(async () => {
  await rm(racine, { recursive: true, force: true });
});

describe("retirerOrphelins — essai par défaut", () => {
  it("l'essai (défaut) liste mais n'écrit rien : ni base, ni journal, ni fichier", async () => {
    const f = faux(
      [{ id: U(1), sourceType: "epingle", isActive: false, updatedAt: ANCIEN }],
      [{ id: "l1", imageAssetId: U(1), retireeLe: ANCIEN }],
    );
    await dossier(U(1));
    await dossier(U(2), { age: ANCIEN });
    const r = await retirerOrphelins({ client: f.client, racine, maintenant: MAINTENANT });
    expect(r.essai).toBe(true);
    expect(r.assets.map((a) => a.id)).toEqual([U(1)]);
    expect(r.dossiers).toEqual([U(2)]);
    expect(f.ecritures).toEqual([]);
    expect(f.journal).toEqual([]);
    expect((await readdir(racine)).sort()).toEqual([U(1), U(2)]);
  });
});

describe("retirerOrphelins — retrait réel", () => {
  it("traite les lignes d'épingle AVANT l'ImageAsset, retire le dossier, journalise", async () => {
    const f = faux(
      [{ id: U(1), sourceType: "epingle", isActive: false, updatedAt: ANCIEN }],
      [{ id: "l1", imageAssetId: U(1), retireeLe: ANCIEN }],
    );
    await dossier(U(1));
    await dossier(U(2), { age: ANCIEN });
    const r = await retirerOrphelins({
      client: f.client,
      racine,
      maintenant: MAINTENANT,
      essai: false,
      adminUserId: "adm-1",
    });
    expect(f.ecritures).toEqual([`epingleSurPage.deleteMany:${U(1)}`, `imageAsset.delete:${U(1)}`]);
    expect(await readdir(racine)).toEqual([]);
    expect(r.retires).toEqual({ assets: 1, lignes: 1, dossiers: 2 });
    expect(f.journal).toHaveLength(1);
    expect(f.journal[0]).toMatchObject({
      adminUserId: "adm-1",
      action: "image_bank.epingles.orphelins_retires",
    });
  });

  it("jamais un asset encore désactivé depuis moins de 30 jours, actif, ou d'une autre source", async () => {
    const f = faux(
      [
        { id: U(1), sourceType: "epingle", isActive: false, updatedAt: RECENT },
        { id: U(2), sourceType: "epingle", isActive: true, updatedAt: ANCIEN },
        { id: U(3), sourceType: "photo", isActive: false, updatedAt: ANCIEN },
      ],
      [],
    );
    for (const n of [1, 2, 3]) await dossier(U(n));
    const r = await retirerOrphelins({
      client: f.client,
      racine,
      maintenant: MAINTENANT,
      essai: false,
    });
    expect(f.ecritures).toEqual([]);
    expect(r.retires).toEqual({ assets: 0, lignes: 0, dossiers: 0 });
    expect((await readdir(racine)).sort()).toEqual([U(1), U(2), U(3)]);
  });

  it("jamais un fichier référencé : une ligne d'épingle ACTIVE bloque le retrait", async () => {
    const f = faux(
      [{ id: U(1), sourceType: "epingle", isActive: false, updatedAt: ANCIEN }],
      [{ id: "l1", imageAssetId: U(1), retireeLe: null }],
    );
    await dossier(U(1));
    const r = await retirerOrphelins({
      client: f.client,
      racine,
      maintenant: MAINTENANT,
      essai: false,
    });
    expect(f.ecritures).toEqual([]);
    expect(r.ignores.some((i) => i.cible === U(1))).toBe(true);
    expect(await readdir(racine)).toEqual([U(1)]);
  });

  it("dossier du volume : jamais s'il a une ligne, sans marqueur d'épingle, trop récent, ou nom non-UUID", async () => {
    const f = faux([{ id: U(1), sourceType: "photo", isActive: true, updatedAt: ANCIEN }], []);
    await dossier(U(1), { age: ANCIEN }); // a une ligne (autre source)
    await dossier(U(2), { age: ANCIEN, marqueur: false }); // autre source / sans marqueur
    await dossier(U(3), { age: new Date(MAINTENANT.getTime() - 60_000) }); // import en cours
    await dossier("..-pas-un-uuid", { age: ANCIEN });
    await dossier(U(4), { age: ANCIEN }); // le seul orphelin
    const r = await retirerOrphelins({
      client: f.client,
      racine,
      maintenant: MAINTENANT,
      essai: false,
    });
    expect(r.dossiers).toEqual([U(4)]);
    expect((await readdir(racine)).sort()).toEqual(["..-pas-un-uuid", U(1), U(2), U(3)]);
  });

  it("traversée : un lien symbolique nommé comme un UUID n'est jamais suivi", async () => {
    const dehors = await mkdtemp(join(tmpdir(), "dehors-"));
    await writeFile(join(dehors, MARQUEUR_EPINGLE), "");
    await writeFile(join(dehors, "precieux.txt"), "x");
    await symlink(dehors, join(racine, U(9)));
    const f = faux([], []);
    const r = await retirerOrphelins({
      client: f.client,
      racine,
      maintenant: MAINTENANT,
      essai: false,
    });
    expect(r.dossiers).toEqual([]);
    expect((await readdir(dehors)).sort()).toEqual([MARQUEUR_EPINGLE, "precieux.txt"]);
    await rm(dehors, { recursive: true, force: true });
  });

  it("une racine absente ou vide ne plante pas et ne retire rien", async () => {
    const f = faux([], []);
    const r = await retirerOrphelins({
      client: f.client,
      racine: join(racine, "inexistante"),
      maintenant: MAINTENANT,
      essai: false,
    });
    expect(r.dossiers).toEqual([]);
    expect(f.journal).toEqual([]);
  });
});
