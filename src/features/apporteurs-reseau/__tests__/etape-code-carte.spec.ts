import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: { v: true },
  codes: new Map<string, string>(),
  codesLus: vi.fn(),
  apporteurs: vi.fn(),
  retires: vi.fn(),
  assurer: vi.fn(),
  signaler: vi.fn(),
}));

vi.mock("../interrupteur-carte-visite", () => ({ carteVisiteActive: () => h.actif.v }));
vi.mock("../carte-code", () => ({ assurerCodeCarte: (...a: unknown[]) => h.assurer(...a) }));
vi.mock("../retrait", () => ({ idsRetires: () => h.retires() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurCarteCode: { findMany: (...a: unknown[]) => h.codesLus(...a) },
    apporteurReseau: { findMany: (...a: unknown[]) => h.apporteurs(...a) },
  },
}));

import { CODES_CARTE_PAR_PASSAGE, passerCodesCarte } from "../etape-code-carte";

const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `a${i}` }));

beforeEach(() => {
  vi.clearAllMocks();
  h.actif.v = true;
  h.codes.clear();
  h.codesLus.mockImplementation(async () =>
    [...h.codes.keys()].map((apporteurId) => ({ apporteurId })),
  );
  h.retires.mockResolvedValue(new Set<string>());
  h.apporteurs.mockImplementation(async (a: { where: { id?: { notIn: string[] } } }) =>
    ids(3).filter((x) => !(a.where.id?.notIn ?? []).includes(x.id)),
  );
  // Idempotent comme le vrai : un code existant est rendu tel quel.
  h.assurer.mockImplementation(async (id: string) => {
    if (!h.codes.has(id)) h.codes.set(id, `code-${id}`);
    return h.codes.get(id);
  });
});

describe("étape « codes-carte » du passage quotidien", () => {
  it("deux passages = un seul code par apporteur", async () => {
    const un = await passerCodesCarte();
    const deux = await passerCodesCarte();
    expect(un.crees).toBe(3);
    expect(deux.crees).toBe(0);
    expect(h.codes.size).toBe(3);
    expect(h.assurer).toHaveBeenCalledTimes(3);
  });

  it("n'écarte pas le dossier d'essai et écarte les retirés et les contrats finis", async () => {
    h.retires.mockResolvedValue(new Set(["a1"]));
    await passerCodesCarte();
    const where = h.apporteurs.mock.calls[0]![0].where;
    expect(where).toMatchObject({ statut: "signe", resilieAt: null, effaceLe: null });
    expect(where.siren).toBeUndefined();
    expect(where.id.notIn).toContain("a1");
    expect(h.assurer.mock.calls.map((c) => c[0])).toEqual(["a0", "a2"]);
  });

  it("borne à 200 par passage, du plus ancien au plus récent", async () => {
    h.apporteurs.mockResolvedValue(ids(450));
    await passerCodesCarte();
    expect(h.assurer).toHaveBeenCalledTimes(CODES_CARTE_PAR_PASSAGE);
    expect(CODES_CARTE_PAR_PASSAGE).toBe(200);
    const arg = h.apporteurs.mock.calls[0]![0];
    expect(arg.take).toBe(200);
    expect(arg.orderBy).toEqual([{ signeParSocieteAt: "asc" }, { id: "asc" }]);
  });

  it("interrupteur éteint : aucun appel, aucune lecture", async () => {
    h.actif.v = false;
    const r = await passerCodesCarte();
    expect(r).toEqual({ crees: 0, erreurs: 0 });
    expect(h.assurer).not.toHaveBeenCalled();
    expect(h.apporteurs).not.toHaveBeenCalled();
  });

  it("l'erreur d'un apporteur n'arrête pas les suivants et ne part qu'avec un nom d'erreur", async () => {
    h.assurer.mockImplementation(async (id: string) => {
      if (id === "a0") throw new Error("boom a0");
      return `code-${id}`;
    });
    const r = await passerCodesCarte();
    expect(h.assurer).toHaveBeenCalledTimes(3);
    expect(r).toEqual({ crees: 2, erreurs: 1 });
    expect(h.signaler).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.signaler.mock.calls)).not.toContain("a0");
  });
});
