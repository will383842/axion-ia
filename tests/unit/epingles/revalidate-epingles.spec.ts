import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  revalidateAndPurge: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
  revalidateTag: mocks.revalidateTag,
}));
vi.mock("@/lib/prisma", () => ({ prisma: { epingleSurPage: { findMany: mocks.findMany } } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: mocks.revalidateAndPurge,
  MAX_URLS_PAR_PURGE: 30,
}));

import { POST } from "@/app/api/internal/revalidate/epingles/route";
import { PAQUET_PRECHAUFFAGE, prechaufferEpingles } from "@/server/epingles/prechauffage";
import { etiquetteEpingles } from "@/server/epingles/apres-reception";

const SECRET = "secret-de-revalidation";
const requete = (secret: string | null = SECRET): Request =>
  new Request("https://axion-ia.com/api/internal/revalidate/epingles", {
    method: "POST",
    headers: secret === null ? {} : { "X-Revalidate-Secret": secret },
  });
const chemins = (n: number): string[] =>
  Array.from({ length: n }, (_, i) => `/fr/page-${String(i).padStart(3, "0")}`);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("REVALIDATE_SECRET", SECRET);
  vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "true");
  mocks.checkRateLimit.mockResolvedValue({ allowed: true });
  mocks.findMany.mockResolvedValue([]);
  mocks.revalidateAndPurge.mockImplementation(async (liste: string[]) => ({
    cheminsRevalides: liste,
    urlsPurgees: liste,
    edgeConfigure: true,
    urlsEcartees: 0,
  }));
});

describe("prechaufferEpingles — paquets de 30", () => {
  it("le paquet vaut 30, le plafond Cloudflare Free", () => {
    expect(PAQUET_PRECHAUFFAGE).toBe(30);
  });

  it("73 chemins → 3 paquets (30, 30, 13), chacun revalidé puis purgé", async () => {
    const liste = chemins(73);
    const r = await prechaufferEpingles({
      lireChemins: async () => liste,
      revalidateTag: mocks.revalidateTag,
      revalidatePath: mocks.revalidatePath,
      revalidateAndPurge: mocks.revalidateAndPurge,
    });
    expect(mocks.revalidateAndPurge.mock.calls.map((c) => (c[0] as string[]).length)).toEqual([
      30, 30, 13,
    ]);
    expect(r).toMatchObject({ chemins: 73, paquets: 3, revalides: 73, purges: 73, erreurs: 0 });
    // L'étiquette précède le chemin : chaque chemin reçoit sa `epingles-page:<chemin>`.
    expect(mocks.revalidateTag.mock.calls.map((c) => c[0])).toEqual(liste.map(etiquetteEpingles));
  });

  it("aucun chemin → aucun appel de purge", async () => {
    const r = await prechaufferEpingles({
      lireChemins: async () => [],
      revalidateTag: mocks.revalidateTag,
      revalidatePath: mocks.revalidatePath,
      revalidateAndPurge: mocks.revalidateAndPurge,
    });
    expect(mocks.revalidateAndPurge).not.toHaveBeenCalled();
    expect(r).toMatchObject({ chemins: 0, paquets: 0 });
  });

  it("un paquet qui échoue n'empêche pas les suivants et se compte en erreurs", async () => {
    mocks.revalidateAndPurge.mockRejectedValueOnce(new Error("CF en panne"));
    const r = await prechaufferEpingles({
      lireChemins: async () => chemins(65),
      revalidateTag: mocks.revalidateTag,
      revalidatePath: mocks.revalidatePath,
      revalidateAndPurge: mocks.revalidateAndPurge,
    });
    expect(mocks.revalidateAndPurge).toHaveBeenCalledTimes(3);
    expect(r.erreurs).toBe(1);
    expect(r.revalides).toBe(35);
  });
});

describe("POST /api/internal/revalidate/epingles", () => {
  it("503 sans REVALIDATE_SECRET côté serveur", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "");
    expect((await POST(requete() as never)).status).toBe(503);
  });

  it("401 sans en-tête ou avec un mauvais secret, sans toucher à la base", async () => {
    expect((await POST(requete(null) as never)).status).toBe(401);
    expect((await POST(requete("faux") as never)).status).toBe(401);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("429 quand le débit est dépassé", async () => {
    mocks.checkRateLimit.mockResolvedValue({ allowed: false });
    expect((await POST(requete() as never)).status).toBe(429);
  });

  it("interrupteur éteint : 200 sans rien lire ni purger", async () => {
    vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "");
    const res = await POST(requete() as never);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ actif: false, chemins: 0 });
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.revalidateAndPurge).not.toHaveBeenCalled();
  });

  it("lit les chemins DISTINCTS des épingles non retirées, puis revalide par paquets de 30", async () => {
    mocks.findMany.mockResolvedValue(chemins(31).map((chemin) => ({ chemin })));
    const res = await POST(requete() as never);
    expect(res.status).toBe(200);
    const arg = mocks.findMany.mock.calls[0]?.[0] as {
      distinct: string[];
      where: { retireeLe: null };
    };
    expect(arg.distinct).toEqual(["chemin"]);
    expect(arg.where.retireeLe).toBeNull();
    expect(mocks.revalidateAndPurge.mock.calls.map((c) => (c[0] as string[]).length)).toEqual([
      30, 1,
    ]);
    expect(await res.json()).toMatchObject({ actif: true, chemins: 31, paquets: 2 });
  });

  it("panne de la base : 500 JSON, jamais d'exception qui remonte", async () => {
    mocks.findMany.mockRejectedValue(new Error("db down"));
    const res = await POST(requete() as never);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ erreur: "lecture-chemins" });
  });
});
