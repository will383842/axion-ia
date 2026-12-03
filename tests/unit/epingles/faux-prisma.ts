/**
 * Faux client Prisma EN MÉMOIRE pour les tests de la réception des épingles. Rejoue les unicités
 * (nonce, visuelId+index, slug) et sérialise les transactions comme le ferait
 * `pg_advisory_xact_lock` (une seule transaction à la fois).
 */
type Ligne = Record<string, unknown>;

const p2002 = (): Error => Object.assign(new Error("Unique constraint failed"), { code: "P2002" });

export function creerFauxPrisma() {
  const epingles: Ligne[] = [];
  const nonces: Ligne[] = [];
  const assets: Ligne[] = [];
  const traductions: Ligne[] = [];
  const ecritures: string[] = [];
  let file: Promise<unknown> = Promise.resolve();

  const trouve = (l: Ligne, where: Ligne) =>
    Object.entries(where).every(([k, v]) => {
      if (k === "visuelId_index") {
        const w = v as { visuelId: string; index: number };
        return l.visuelId === w.visuelId && l.index === w.index;
      }
      return l[k] === v;
    });
  const avecAsset = (e: Ligne) => {
    const a = assets.find((x) => x.id === e.imageAssetId);
    return {
      ...e,
      imageAsset: a
        ? {
            ...a,
            translations: traductions.filter((t) => t.imageId === a.id && t.languageCode === "fr"),
          }
        : a,
    };
  };

  const client = {
    epingleReception: {
      create: async ({ data }: { data: Ligne }) => {
        if (nonces.some((n) => n.nonce === data.nonce)) throw p2002();
        nonces.push({ recueLe: new Date(), ...data });
        return data;
      },
      deleteMany: async () => ({ count: 0 }),
    },
    epingleSurPage: {
      findUnique: async ({ where }: { where: Ligne }) => {
        const e = epingles.find((l) => trouve(l, where));
        return e ? avecAsset(e) : null;
      },
      findMany: async ({ where }: { where?: Ligne } = {}) =>
        epingles
          .filter((l) =>
            Object.entries(where ?? {}).every(([k, v]) => (v === undefined ? true : l[k] === v)),
          )
          .map(avecAsset),
      upsert: async ({ where, create, update }: { where: Ligne; create: Ligne; update: Ligne }) => {
        ecritures.push("epingleSurPage.upsert");
        const e = epingles.find((l) => trouve(l, where));
        if (e) return Object.assign(e, update);
        const n = { id: `ep-${epingles.length + 1}`, retireeLe: null, ...create };
        epingles.push(n);
        return n;
      },
      update: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        ecritures.push("epingleSurPage.update");
        const e = epingles.find((l) => trouve(l, where));
        if (!e) throw new Error("introuvable");
        return Object.assign(e, data);
      },
    },
    imageAsset: {
      create: async ({ data }: { data: Ligne }) => {
        ecritures.push("imageAsset.create");
        if (assets.some((a) => a.slug === data.slug || a.id === data.id)) throw p2002();
        assets.push({ ...data });
        return data;
      },
      update: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        ecritures.push("imageAsset.update");
        const a = assets.find((l) => l.id === where.id);
        if (!a) throw new Error("introuvable");
        return Object.assign(a, data);
      },
      findUnique: async ({ where }: { where: Ligne }) =>
        assets.find((l) => l.id === where.id) ?? null,
    },
    imageAssetTranslation: {
      create: async ({ data }: { data: Ligne }) => {
        ecritures.push("imageAssetTranslation.create");
        traductions.push({ ...data });
        return data;
      },
      updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        ecritures.push("imageAssetTranslation.updateMany");
        for (const t of traductions) if (trouve(t, where)) Object.assign(t, data);
        return { count: 1 };
      },
    },
    $executeRaw: async () => 0,
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const suite = file.then(() => fn(client));
      file = suite.catch(() => undefined);
      return suite;
    },
  };

  return { client, epingles, nonces, assets, traductions, ecritures };
}
