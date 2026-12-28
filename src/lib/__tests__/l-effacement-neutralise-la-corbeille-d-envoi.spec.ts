// @vitest-environment node
/**
 * Plan 39-3 — `eraseEmailTracesForEmail` NEUTRALISE la corbeille d'envoi (`email_outbox`), il ne
 * la supprime plus. Données personnelles vidées, ligne gardée, `efface_le` daté, entrée au journal
 * des effacements (cible `email_outbox`). Ce qui n'était pas parti ne partira jamais.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { table, type Table } from "@/server/newsletter/__tests__/base-en-memoire";

const base = vi.hoisted(() => ({ tables: {} as Record<string, unknown> }));

vi.mock("@/lib/prisma", () => {
  const prisma: unknown = new Proxy(
    {},
    {
      get(_c, modele: string) {
        if (modele === "$transaction") return async (f: (t: unknown) => unknown) => f(prisma);
        const t = base.tables[modele];
        if (!t) throw new Error(`table inattendue : ${modele}`);
        return t;
      },
    },
  );
  return { prisma };
});

import { eraseEmailTracesForEmail } from "@/lib/rgpd-erase";

const PERSONNE = "camille.dupont@example.invalid";
const AUTRE = "alex.martin@example.invalid";

let tables: Record<string, Table>;
let journal: Array<Record<string, unknown>>;

function ligne(id: string, recipient: string, statut: string): Record<string, unknown> {
  return {
    id,
    recipient,
    statut,
    template: "devis-relance",
    jobId: `job-${id}`,
    sujet: "Votre devis, Camille",
    payload: { prenom: "Camille" },
    messagePersonnalise: "Bonjour Camille",
    attachments: ["r2/devis.pdf"],
    refuseMotif: null,
    refuseAt: null,
    effaceLe: null,
  };
}

beforeEach(() => {
  journal = [];
  tables = {
    setting: table([]),
    emailLog: table([]),
    emailLogContent: table([]),
    emailZohoEnvoye: table([]),
    emailNonRange: table([]),
    $queryRaw: (async () => [{ ok: true }]) as unknown as Table,
    effacementJournal: {
      createMany: async (a: { data: Array<Record<string, unknown>> }) => {
        journal.push(...a.data);
        return { count: a.data.length };
      },
      findMany: async () => [],
    } as unknown as Table,
    emailOutbox: table([
      ligne("o1", PERSONNE, "a_valider"),
      ligne("o2", PERSONNE, "approuve"),
      ligne("o3", PERSONNE, "envoye"),
      ligne("o4", AUTRE, "a_valider"),
    ]),
  };
  const deleteMany = vi.spyOn(tables["emailOutbox"]!, "deleteMany");
  void deleteMany;
  base.tables = tables;
});

describe("l'effacement neutralise la corbeille d'envoi", () => {
  it("🔴 ne supprime aucune ligne, et compte les lignes neutralisées", async () => {
    const r = await eraseEmailTracesForEmail(PERSONNE);
    expect(tables["emailOutbox"]!.deleteMany).not.toHaveBeenCalled();
    expect(tables["emailOutbox"]!.lignes).toHaveLength(4);
    expect(r.outboxNeutralises).toBe(3);
  });

  it("vide les champs personnels, date l'effacement, garde le jobId", async () => {
    await eraseEmailTracesForEmail(PERSONNE);
    for (const id of ["o1", "o2", "o3"]) {
      const l = tables["emailOutbox"]!.lignes.find((x) => x["id"] === id)!;
      expect(String(l["recipient"])).toMatch(/^erased:.+@erased\.local$/);
      expect(l["sujet"]).toBe("[effacé]");
      expect(l["payload"]).toEqual({});
      expect(l["messagePersonnalise"]).toBeNull();
      expect(l["attachments"]).not.toEqual(["r2/devis.pdf"]);
      expect(l["effaceLe"]).toBeInstanceOf(Date);
      expect(l["jobId"]).toBe(`job-${id}`);
    }
  });

  it("refuse ce qui n'est pas parti ; une ligne envoyée reste envoyée", async () => {
    await eraseEmailTracesForEmail(PERSONNE);
    const statut = (id: string) =>
      tables["emailOutbox"]!.lignes.find((x) => x["id"] === id)!["statut"];
    expect(statut("o1")).toBe("refuse");
    expect(statut("o2")).toBe("refuse");
    expect(statut("o3")).toBe("envoye");
  });

  it("journalise chaque ligne (cible email_outbox) et laisse l'autre personne intacte", async () => {
    await eraseEmailTracesForEmail(PERSONNE);
    expect(journal.map((j) => [j["tableCible"], j["ligneId"], j["motif"]])).toEqual([
      ["email_outbox", "o1", "art17"],
      ["email_outbox", "o2", "art17"],
      ["email_outbox", "o3", "art17"],
    ]);
    const autre = tables["emailOutbox"]!.lignes.find((x) => x["id"] === "o4")!;
    expect(autre["recipient"]).toBe(AUTRE);
    expect(autre["statut"]).toBe("a_valider");
    expect(autre["effaceLe"]).toBeNull();
  });

  it("second passage : aucune écriture", async () => {
    await eraseEmailTracesForEmail(PERSONNE);
    const avant = structuredClone(tables["emailOutbox"]!.lignes);
    journal.length = 0;
    const r = await eraseEmailTracesForEmail(PERSONNE);
    expect(r.outboxNeutralises).toBe(0);
    expect(journal).toEqual([]);
    expect(tables["emailOutbox"]!.lignes).toEqual(avant);
  });
});
