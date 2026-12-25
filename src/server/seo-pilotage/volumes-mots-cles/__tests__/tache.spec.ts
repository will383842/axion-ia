import { describe, expect, it, vi } from "vitest";
import { tacheVolumesMotsCles, type DepsVolumes } from "../tache";
import { CLE_CARTE_VOLUMES, normaliserRequete, type CarteVolumes } from "../volumes";

vi.mock("@/server/content-gen/plan-365/plan-complet", () => ({ PLAN_COMPLET: [] }));

const ENV = { BING_VOLUMES_ENABLED: "true", BING_WMT_API_KEY: "k", DATABASE_URL: "postgresql://a" };
const MAINTENANT = new Date("2026-12-21T08:00:00Z");

const semaines = (n: number) => ({
  lignes: Array.from({ length: 12 }, (_, i) => ({
    semaine: new Date(Date.UTC(2026, 0, 5 + 7 * i)),
    impressions: n,
  })),
});

function monter(opts: {
  mots?: string[];
  carte?: CarteVolumes;
  volumes?: Record<string, number | null>;
  configEnErreur?: boolean;
  ecritureEnErreurDepuis?: number;
}) {
  const mots = opts.mots ?? ["alpha cloud", "bravo cloud", "charlie cloud", "delta cloud"];
  let carte: CarteVolumes | null = opts.carte ?? null;
  let ecritures = 0;
  const upsert = vi.fn(async (a: { update: { value: CarteVolumes } }) => {
    ecritures++;
    if (opts.ecritureEnErreurDepuis && ecritures >= opts.ecritureEnErreurDepuis) {
      throw new Error("crash");
    }
    carte = JSON.parse(JSON.stringify(a.update.value));
  });
  const updateMany = vi.fn(async (_a: { where: { id: { in: string[] } } }) => ({ count: 0 }));
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn(async () => {
        if (opts.configEnErreur) throw new Error("table absente");
        return carte ? { value: carte } : null;
      }),
      upsert: opts.configEnErreur
        ? vi.fn(async () => {
            throw new Error("table absente");
          })
        : upsert,
    },
    keyword: {
      findMany: vi.fn(async () =>
        mots.map((term, i) => ({
          id: `k${i}`,
          term,
          searchVolume: opts.volumes?.[`k${i}`] ?? null,
        })),
      ),
      updateMany,
    },
    gscPageRequeteSemaine: { groupBy: vi.fn(async () => []) },
    gscRequete: { findMany: vi.fn(async () => []) },
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
  };
  const lireKw = vi.fn(async (_q: string): Promise<unknown> => semaines(12));
  const deps = {
    prisma,
    lireKw,
    lireRequetesBing: vi.fn(async () => []),
    pause: vi.fn(async () => {}),
    horloge: () => MAINTENANT,
    env: ENV,
  } as unknown as DepsVolumes;
  return { deps, prisma, lireKw, updateMany, lireCarteStockee: () => carte };
}

describe("tacheVolumesMotsCles", () => {
  it("interrupteur absent : saute sans lecture base ni réseau", async () => {
    const m = monter({});
    const r = await tacheVolumesMotsCles({ ...m.deps, env: { ...ENV, BING_VOLUMES_ENABLED: "1" } });
    expect(r).toEqual({ issue: "saute", motif: "volumes_eteint" });
    expect(m.prisma.contentGenConfig.findUnique).not.toHaveBeenCalled();
    expect(m.lireKw).not.toHaveBeenCalled();
  });

  it("clé absente et stub : sautent", async () => {
    const a = monter({});
    expect(
      await tacheVolumesMotsCles({ ...a.deps, env: { BING_VOLUMES_ENABLED: "true" } }),
    ).toMatchObject({
      issue: "saute",
      motif: "clé Bing absente du worker",
    });
    expect(
      await tacheVolumesMotsCles({
        ...a.deps,
        env: { ...ENV, DATABASE_URL: "postgresql://s@stub.invalid/x" },
      }),
    ).toEqual({ issue: "saute", motif: "stub" });
    expect(a.lireKw).not.toHaveBeenCalled();
  });

  it("quota au 3e mot : arrêt quota, 2 mesures, carte écrite", async () => {
    const m = monter({});
    m.lireKw
      .mockResolvedValueOnce(semaines(12))
      .mockResolvedValueOnce(semaines(12))
      .mockResolvedValueOnce({ quota: true } as never);
    const r = await tacheVolumesMotsCles(m.deps);
    expect(r).toMatchObject({ issue: "fait", mesures: 2, arret: "quota" });
    const c = m.lireCarteStockee()!;
    expect(Object.values(c).filter((e) => e.le)).toHaveLength(2);
    expect(m.prisma.contentGenConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: CLE_CARTE_VOLUMES } }),
    );
  });

  it("rejeu : carte identique, aucun appel Bing pour les mots mesurés il y a moins de 90 jours", async () => {
    const m = monter({});
    await tacheVolumesMotsCles(m.deps);
    const premiere = JSON.stringify(m.lireCarteStockee());
    expect(m.lireKw).toHaveBeenCalledTimes(4);
    m.lireKw.mockClear();
    const r = await tacheVolumesMotsCles(m.deps);
    expect(m.lireKw).not.toHaveBeenCalled();
    expect(r).toMatchObject({ issue: "fait", mesures: 0, restants: 0, arret: "fin" });
    expect(JSON.stringify(m.lireCarteStockee())).toBe(premiere);
  });

  it("crash après 30 mots : au rejeu, les 25 premiers ne sont pas relus", async () => {
    const mots = Array.from({ length: 40 }, (_, i) => `sujet numero ${i}x`);
    // 30 mots mesurés, puis l'écriture finale échoue : seule l'écriture des 25 premiers a eu lieu.
    const m = monter({ mots: mots.slice(0, 30), ecritureEnErreurDepuis: 2 });
    expect(await tacheVolumesMotsCles(m.deps)).toEqual({
      issue: "saute",
      motif: "ecriture_impossible",
    });
    const stockee = m.lireCarteStockee()!;
    expect(Object.values(stockee).filter((e) => e.le)).toHaveLength(25);
    const m2 = monter({ mots, carte: stockee });
    m2.lireKw.mockResolvedValue(semaines(12));
    await tacheVolumesMotsCles(m2.deps);
    expect(m2.lireKw).toHaveBeenCalledTimes(15);
    const rappeles = new Set(m2.lireKw.mock.calls.map((c) => normaliserRequete(String(c[0]))));
    for (const [cle, e] of Object.entries(stockee)) if (e.le) expect(rappeles.has(cle)).toBe(false);
  });

  it("ecrireSearchVolume : seulement les ids dont la valeur change", async () => {
    const m = monter({ mots: ["alpha cloud", "bravo cloud"], volumes: { k0: 52 } });
    await tacheVolumesMotsCles(m.deps);
    // k0 a déjà 52 (= valeur calculée) ; k1 est nouveau.
    const ids = m.updateMany.mock.calls.flatMap((c) => c[0].where.id.in);
    expect(ids).toEqual(["k1"]);
  });

  it("content_gen_config en erreur : saute proprement", async () => {
    const m = monter({ configEnErreur: true });
    expect(await tacheVolumesMotsCles(m.deps)).toEqual({
      issue: "saute",
      motif: "stockage_indisponible",
    });
    expect(m.lireKw).not.toHaveBeenCalled();
  });

  it("un null isolé au milieu du lot n'arrête pas le passage ; le terme fautif sort du lot", async () => {
    const m = monter({});
    m.lireKw
      .mockResolvedValueOnce(semaines(12))
      .mockResolvedValueOnce(null)
      .mockResolvedValue(semaines(12));
    const r = await tacheVolumesMotsCles(m.deps);
    expect(r).toMatchObject({ issue: "fait", mesures: 3, arret: "fin" });
    expect(m.lireKw).toHaveBeenCalledTimes(4);
    // Rejeu le jour même : le terme fautif a une date courte, il n'est pas relu.
    m.lireKw.mockClear();
    await tacheVolumesMotsCles(m.deps);
    expect(m.lireKw).not.toHaveBeenCalled();
    // 15 jours plus tard : il redevient candidat, seul.
    const plusTard = monter({ carte: m.lireCarteStockee()! });
    plusTard.deps = { ...plusTard.deps, horloge: () => new Date("2027-01-05T08:00:00Z") };
    await tacheVolumesMotsCles(plusTard.deps);
    expect(plusTard.lireKw).toHaveBeenCalledTimes(1);
  });

  it("trois null de suite arrêtent le passage (echec)", async () => {
    const m = monter({
      mots: ["alpha cloud", "bravo cloud", "charlie cloud", "delta cloud", "echo cloud"],
    });
    m.lireKw.mockResolvedValue(null);
    const r = await tacheVolumesMotsCles(m.deps);
    expect(r).toMatchObject({ issue: "fait", mesures: 0, arret: "echec" });
    expect(m.lireKw).toHaveBeenCalledTimes(3);
  });

  it("le 429 reste un arrêt immédiat", async () => {
    const m = monter({});
    m.lireKw.mockResolvedValueOnce({ quota: true });
    const r = await tacheVolumesMotsCles(m.deps);
    expect(r).toMatchObject({ arret: "quota", mesures: 0 });
    expect(m.lireKw).toHaveBeenCalledTimes(1);
  });

  it("réponse 200 vide : pas de date à 90 jours, rejouable à 14 jours", async () => {
    const m = monter({ mots: ["alpha cloud"] });
    m.lireKw.mockResolvedValue({ lignes: [] });
    await tacheVolumesMotsCles(m.deps);
    const e = Object.values(m.lireCarteStockee()!)[0]!;
    expect(e.bing).toBeNull();
    // 2026-12-21 − 76 jours : redevient candidat après 14 jours.
    expect(e.le).toBe("2026-10-06");
    m.lireKw.mockClear();
    await tacheVolumesMotsCles(m.deps);
    expect(m.lireKw).not.toHaveBeenCalled();
  });

  it("une erreur d'écriture intermédiaire n'empêche pas l'écriture finale des mesures obtenues", async () => {
    const m = monter({ ecritureEnErreurDepuis: 1 });
    expect(await tacheVolumesMotsCles(m.deps)).toEqual({
      issue: "saute",
      motif: "ecriture_impossible",
    });
    expect(m.prisma.contentGenConfig.upsert).toHaveBeenCalled();
  });
});
