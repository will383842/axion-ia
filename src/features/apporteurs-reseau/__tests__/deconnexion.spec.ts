import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  count: 1,
  version: 3,
  transactionCalls: 0,
  where: null as unknown,
  data: null as unknown,
  logs: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => {
  // `updateMany` et `activityLog.create` ne vivent QUE sur le client de transaction : si la
  // déconnexion les appelait hors de `$transaction`, le mock n'exposerait rien et le test
  // échouerait. Le compare-and-set est simulé : une clé absente/vide ou une version non
  // entière ne désigne aucune ligne (0 ligne touchée).
  const tx = {
    apporteurReseau: {
      updateMany: vi.fn(
        async (a: { where: { id?: unknown; versionLien?: unknown }; data: unknown }) => {
          d.where = a.where;
          d.data = a.data;
          if (typeof a.where.id !== "string" || a.where.id.length === 0) return { count: 0 };
          if (!Number.isSafeInteger(a.where.versionLien)) return { count: 0 };
          if (d.count !== 1) return { count: d.count };
          d.version += 1;
          return { count: 1 };
        },
      ),
    },
    activityLog: {
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        d.logs.push(a.data);
      }),
    },
  };
  return {
    prisma: {
      $transaction: vi.fn(async (fn: (t: unknown) => unknown) => {
        d.transactionCalls += 1;
        return fn(tx);
      }),
    },
  };
});

import { deconnecterApporteur } from "../deconnexion";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
// Un jeton de lien valide en forme (43 caractères base64url) : la trace ne doit jamais le citer.
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

const ENTREES_INVALIDES: Array<[string, unknown, unknown]> = [
  ["apporteurId vide", "", 3],
  ["apporteurId absent", undefined, 3],
  ["versionLue NaN", ID, Number.NaN],
  ["versionLue absente", ID, undefined],
];

beforeEach(() => {
  d.count = 1;
  d.version = 3;
  d.transactionCalls = 0;
  d.where = null;
  d.data = null;
  d.logs.length = 0;
});

describe("déconnexion de l'apporteur", () => {
  it("version lue encore courante : coupe le lien et journalise, sans adminUserId", async () => {
    expect(await deconnecterApporteur(ID, 3)).toBe(true);
    expect(d.where).toEqual({ id: ID, versionLien: 3 });
    expect(d.data).toEqual({ versionLien: { increment: 1 } });
    // Égalité STRICTE : aucun champ en trop dans la trace.
    expect(d.logs[0]).toStrictEqual({
      action: "apporteur.deconnexion",
      targetType: "apporteur_reseau",
      targetId: ID,
      changes: { versionLien: { de: 3, a: 4 }, par: "apporteur" },
    });
    expect(d.logs[0]).not.toHaveProperty("ip");
    expect(d.logs[0]).not.toHaveProperty("adminUserId");
    // Ni le jeton du lien ni un champ « jeton » ne fuitent dans la journalisation.
    expect(JSON.stringify(d.logs[0])).not.toContain(JETON);
    expect(JSON.stringify(d.logs[0])).not.toMatch(/jeton/i);
    expect(d.version).toBe(4);
  });

  it("passe par une seule transaction : les écritures ne sortent pas du client tx", async () => {
    await deconnecterApporteur(ID, 3);
    expect(d.transactionCalls).toBe(1);
  });

  it("deux lignes touchées : false et aucune trace", async () => {
    d.count = 2;
    expect(await deconnecterApporteur(ID, 3)).toBe(false);
    expect(d.logs).toHaveLength(0);
    expect(d.version).toBe(3);
  });

  it("lien déjà coupé ou changé entre-temps : rien n'est journalisé", async () => {
    d.count = 0;
    expect(await deconnecterApporteur(ID, 3)).toBe(false);
    expect(d.logs).toHaveLength(0);
    expect(d.version).toBe(3);
  });

  it("le compare-and-set porte sur la version lue", async () => {
    await deconnecterApporteur(ID, 7);
    expect(d.where).toMatchObject({ versionLien: 7 });
  });

  it.each(ENTREES_INVALIDES)(
    "entrée invalide (%s) : false, aucune ligne écrite, aucune trace",
    async (_nom, id, version) => {
      expect(await deconnecterApporteur(id as string, version as number)).toBe(false);
      expect(d.version).toBe(3);
      expect(d.logs).toHaveLength(0);
    },
  );
});
