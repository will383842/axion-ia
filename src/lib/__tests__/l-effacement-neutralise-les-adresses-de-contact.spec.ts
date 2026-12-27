// @vitest-environment node
/**
 * Plan 39-4 — `effacerCibleParAdresses` NEUTRALISE les adresses de la personne
 * (`client_contact_adresses`), il ne les supprime plus : adresse remplacée par un pseudonyme,
 * empreinte et ligne gardées, `efface_le` daté. Idempotent.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { table, type Table } from "@/server/newsletter/__tests__/base-en-memoire";

const base = vi.hoisted(() => ({ tables: {} as Record<string, unknown> }));

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => `h:${e}`,
  normalizeEmail: (e: string) => e.trim().toLowerCase(),
}));

vi.mock("@/lib/prisma", () => {
  const vide = () => table([]);
  const prisma: unknown = new Proxy(
    {},
    {
      get(_c, modele: string) {
        if (modele === "$transaction") return async (f: (t: unknown) => unknown) => f(prisma);
        if (modele === "$executeRawUnsafe") return async () => 0;
        if (modele === "$queryRaw") return async () => [{ ok: true }];
        if (modele === "then") return undefined;
        return (base.tables[modele] ??= vide());
      },
    },
  );
  return { prisma };
});

import { effacerCibleParAdresses } from "@/lib/rgpd-erase";

let adresses: Table;
let journal: Array<Record<string, unknown>>;

function adresse(id: string, contactId: string, email: string): Record<string, unknown> {
  return { id, contactId, email, emailHash: `h:${email}`, nature: "pro", effaceLe: null };
}

beforeEach(() => {
  adresses = table([
    adresse("a1", "c1", "alice@exemple.fr"),
    adresse("a2", "c1", "alice@perso.fr"),
    adresse("a3", "c2", "bob@exemple.fr"),
  ]);
  journal = [];
  base.tables = {
    clientContactAdresse: adresses,
    effacementJournal: {
      createMany: async (a: { data: Array<Record<string, unknown>> }) => {
        journal.push(...a.data);
        return { count: a.data.length };
      },
      findMany: async () => [],
    },
  };
});

describe("l'effacement neutralise les adresses de contact", () => {
  it("🔴 ne supprime aucune ligne", async () => {
    const supprimer = vi.spyOn(adresses, "deleteMany");
    await effacerCibleParAdresses(["alice@exemple.fr"]);
    expect(supprimer).not.toHaveBeenCalled();
    expect(adresses.lignes).toHaveLength(3);
  });

  it("remplace TOUTES les adresses de la personne, garde l'empreinte, date l'effacement", async () => {
    await effacerCibleParAdresses(["alice@exemple.fr"]);
    for (const id of ["a1", "a2"]) {
      const l = adresses.lignes.find((x) => x["id"] === id)!;
      expect(l["email"]).toBe(`erased:${l["emailHash"]}@erased.local`);
      expect(String(l["emailHash"])).toMatch(/^h:alice@/);
      expect(l["effaceLe"]).toBeInstanceOf(Date);
    }
  });

  it("laisse l'adresse d'une autre personne intacte", async () => {
    await effacerCibleParAdresses(["alice@exemple.fr"]);
    const autre = adresses.lignes.find((x) => x["id"] === "a3")!;
    expect(autre["email"]).toBe("bob@exemple.fr");
    expect(autre["effaceLe"]).toBeNull();
  });

  it("la personne est inscrite au journal des effacements (cible client_contacts)", async () => {
    await effacerCibleParAdresses(["alice@exemple.fr"]);
    expect(
      journal.some((j) => j["tableCible"] === "client_contacts" && j["ligneId"] === "c1"),
    ).toBe(true);
  });

  it("second passage : aucune écriture sur les adresses", async () => {
    await effacerCibleParAdresses(["alice@exemple.fr"]);
    const avant = structuredClone(adresses.lignes);
    await effacerCibleParAdresses(["alice@exemple.fr"]);
    expect(adresses.lignes).toEqual(avant);
  });
});
