import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateAndPurge, cheminsPagesProvisoires } = vi.hoisted(() => ({
  revalidateAndPurge: vi.fn(),
  cheminsPagesProvisoires: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge }));
vi.mock("@/lib/equipe/pages-provisoires-chemins", () => ({ cheminsPagesProvisoires }));
vi.mock("@/lib/equipe/revalider", async () => ({
  TAILLE_LOT_FICHES: 25,
  expirerCarteCollaborateurs: vi.fn(),
}));

import { revaliderPagesProvisoiresDansNext } from "../revalider-pages-provisoires";

const resultat = (urlsPurgees: string[], edgeConfigure = true) => ({
  cheminsRevalides: [],
  urlsPurgees,
  edgeConfigure,
  urlsEcartees: 0,
});

function chemins(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `/fr/page-${i}`);
}

describe("revaliderPagesProvisoiresDansNext : lots de 25", () => {
  let erreurs: string[];
  beforeEach(() => {
    vi.clearAllMocks();
    erreurs = [];
    vi.spyOn(console, "error").mockImplementation((m: unknown) => void erreurs.push(String(m)));
    revalidateAndPurge.mockImplementation(async (c: string[]) => resultat(c.map((x) => x)));
  });

  // Les deux sens (allumer / éteindre) appellent la même fonction : on rejoue avec deux listes.
  it.each([
    ["allumer", 61],
    ["éteindre", 47],
  ])(
    "%s : plus de 30 chemins, aucun lot ne dépasse 25 et aucun chemin n'est perdu",
    async (_s, n) => {
      const liste = [...chemins(n), ...chemins(5)]; // 5 doublons
      cheminsPagesProvisoires.mockResolvedValue({ chemins: liste, nombre: n, listeLisible: true });
      expect(await revaliderPagesProvisoiresDansNext()).toBe(true);
      const lots = revalidateAndPurge.mock.calls.map((c) => c[0] as string[]);
      expect(lots.every((l) => l.length <= 25)).toBe(true);
      const vus = lots.flat();
      expect(vus).toHaveLength(n);
      expect(new Set(vus).size).toBe(n);
    },
  );

  it("un lot qui lève n'arrête pas les autres", async () => {
    cheminsPagesProvisoires.mockResolvedValue({
      chemins: chemins(60),
      nombre: 60,
      listeLisible: true,
    });
    revalidateAndPurge.mockRejectedValueOnce(new Error("boom"));
    await revaliderPagesProvisoiresDansNext();
    expect(revalidateAndPurge).toHaveBeenCalledTimes(3);
  });

  it("panne Cloudflare (urlsPurgees vide, edge configuré) : événement émis, sans chemin ni slug", async () => {
    cheminsPagesProvisoires.mockResolvedValue({
      chemins: ["/fr/equipe", "/fr/equipe/jean-dupont"],
      nombre: 1,
      listeLisible: true,
    });
    revalidateAndPurge.mockResolvedValue(resultat([], true));
    await revaliderPagesProvisoiresDansNext();
    const sortie = erreurs.join("\n");
    expect(sortie).toContain("equipe_provisoire_bascule_cache_partiel");
    expect(sortie).not.toContain("jean-dupont");
    expect(sortie).not.toContain("/fr/");
  });

  it("edge non configuré (local) : pas d'événement de panne", async () => {
    cheminsPagesProvisoires.mockResolvedValue({ chemins: ["/fr"], nombre: 0, listeLisible: true });
    revalidateAndPurge.mockResolvedValue(resultat([], false));
    await revaliderPagesProvisoiresDansNext();
    expect(erreurs).toHaveLength(0);
  });
});
