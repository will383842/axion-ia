/** « Compléter une entreprise » : effacement et export, joués par la CI (sans PostgreSQL). Données inventées. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  apporteur: null as null | Record<string, unknown>,
  presentations: [] as Array<Record<string, unknown>>,
  complements: vi.fn(),
  maj: vi.fn(),
}));

vi.mock("server-only", () => ({}));
// La trace durable (table `empreintes_interdites`) a ses propres tests.
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => {
  // Toute autre table est vide : seules les tables utiles au test répondent.
  const vide = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    count: async () => 0,
    createMany: async () => ({ count: 0 }),
    updateMany: async () => ({ count: 0 }),
    deleteMany: async () => ({ count: 0 }),
    update: async () => ({}),
  };
  const tables: Record<string, unknown> = {
    apporteurReseau: { ...vide, findUnique: async () => h.apporteur },
    presentationEntreprise: { ...vide, findMany: async () => h.presentations },
    presentationComplement: { findMany: h.complements, updateMany: h.maj },
  };
  return { prisma: new Proxy({}, { get: (_t, nom: string) => tables[nom] ?? vide }) };
});
vi.mock("@/lib/pii-crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/pii-crypto")>()),
  encryptPii: (v: string) => `enc:${v}`,
  decryptPii: (v: string | null) => {
    if (v === "abimee") throw new Error("chiffrement");
    return v ? v.replace(/^enc:/, "") : v;
  },
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { eraseReseauApporteurForEmail } from "../rgpd-erase";
import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

beforeEach(() => {
  h.apporteur = null;
  h.presentations = [];
  h.maj.mockReset().mockResolvedValue({ count: 0 });
  h.complements.mockReset().mockResolvedValue([]);
});

describe("effacement", () => {
  it("personne présentée : la valeur est vidée, en attente comprise", async () => {
    h.presentations = [{ id: "p1" }];
    await eraseReseauApporteurForEmail("personne@exemple.test");
    const ecritures = h.maj.mock.calls.map((c) => c[0]);
    // Deux passages : avant et après le marquage de la présentation.
    expect(ecritures).toHaveLength(4);
    for (const e of ecritures) {
      expect(e.where.presentationId).toEqual({ in: ["p1"] });
      expect(e.data.valeur).toBeNull();
    }
    expect(ecritures[0].where.statut).toBe("propose");
    expect(ecritures[0].data.statut).toBe("refuse");
  });

  it("auteur : détaché, la valeur sur l'entreprise reste", async () => {
    h.apporteur = { id: "a1", noteInterne: null, _count: { commissions: 0 } };
    await eraseReseauApporteurForEmail("auteur@exemple.test");
    const ecritures = h.maj.mock.calls.map((c) => c[0]);
    expect(ecritures).toHaveLength(2);
    for (const e of ecritures) {
      expect(e.where.apporteurId).toBe("a1");
      expect(e.data.apporteurId).toBe("00000000-0000-0000-0000-000000000000");
      expect(e.data).not.toHaveProperty("valeur");
    }
  });
});

describe("export", () => {
  it("l'auteur lit sur quelle entreprise portait sa proposition", async () => {
    h.apporteur = { id: "a1", nom: null, email: null, telephone: null, createdAt: new Date(0) };
    h.presentations = [{ id: "p1", denomination: "Société Exemple" }];
    h.complements.mockImplementation(async (a: { where: { apporteurId?: string } }) =>
      a.where.apporteurId
        ? [
            {
              presentationId: "p1",
              type: "ville",
              valeur: "enc:Grenoble",
              statut: "propose",
              proposeLe: new Date(0),
              decideLe: null,
            },
          ]
        : [],
    );
    const e = await exporterReseauApporteurPour("auteur@exemple.test");
    expect(e.apporteur?.complementsProposes?.[0]?.entreprise).toBe("Société Exemple");
  });

  it("une valeur abîmée se dit « (illisible) » et ne prive pas de toute la copie", async () => {
    h.presentations = [{ id: "p1", denomination: "Société Exemple", personneNom: "enc:Exemple" }];
    h.complements.mockResolvedValue([
      {
        presentationId: "p1",
        type: "ville",
        valeur: "abimee",
        statut: "propose",
        proposeLe: new Date(0),
        decideLe: null,
      },
    ]);
    const e = await exporterReseauApporteurPour("personne@exemple.test");
    expect(e.presenteePar[0]!.complements?.[0]?.valeur).toBe("(illisible)");
  });

  it("la personne présentée lit ce qui est proposé sur son entreprise, sans l'auteur", async () => {
    h.presentations = [{ id: "p1", denomination: "Société Exemple", personneNom: "enc:Exemple" }];
    h.complements.mockResolvedValue([
      {
        presentationId: "p1",
        type: "ville",
        valeur: "enc:Grenoble",
        statut: "propose",
        proposeLe: new Date(0),
        decideLe: null,
      },
    ]);
    const e = await exporterReseauApporteurPour("personne@exemple.test");
    expect(e.presenteePar[0]!.complements).toEqual([
      {
        type: "ville",
        valeur: "Grenoble",
        statut: "propose",
        proposeLe: new Date(0),
        decideLe: null,
      },
    ]);
  });
});
