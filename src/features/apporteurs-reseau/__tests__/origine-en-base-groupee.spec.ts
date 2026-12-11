/**
 * Équivalence : la lecture groupée de l'origine du lien rend, candidat par candidat, la même date
 * que `origineEnBase`, avec deux requêtes au total.
 */
import { describe, expect, it, vi } from "vitest";

type Ligne = {
  template: string;
  entityType: string;
  entityId: string;
  status: string;
  sentAt: Date | null;
  createdAt: Date;
  jobId: string | null;
};

const base = vi.hoisted(() => ({ lignes: [] as unknown[], appels: 0 }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: vi.fn(async (a: { where: Record<string, unknown>; take?: number }) => {
        base.appels += 1;
        const w = a.where as {
          template: string;
          entityType: string;
          entityId: string | { in: string[] };
          status: unknown;
        };
        const ids = typeof w.entityId === "string" ? [w.entityId] : w.entityId.in;
        const partis = typeof w.status === "string";
        const l = (base.lignes as Ligne[])
          .filter((x) => x.template === w.template && x.entityType === w.entityType)
          .filter((x) => ids.includes(x.entityId))
          .filter((x) =>
            partis ? x.status === "sent" && x.sentAt !== null : x.status !== "failed",
          )
          .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
        return a.take ? l.slice(0, a.take) : l;
      }),
    },
  },
}));

import { origineEnBase, origineEnBaseGroupee } from "../expiration-lien";

const j = (n: number) => new Date(Date.UTC(2026, 10, n, 10));
const lien = (id: string, jour: number, status = "sent"): Ligne => ({
  template: "apporteur-dossier-lien",
  entityType: "ApporteurReseau",
  entityId: id,
  status,
  sentAt: status === "sent" ? j(jour) : null,
  createdAt: j(jour),
  jobId: null,
});
const retenu = (sid: string, jour: number): Ligne => ({
  template: "apporteur-issue-retenu",
  entityType: "Submission",
  entityId: sid,
  status: "sent",
  sentAt: j(jour),
  createdAt: j(jour),
  jobId: null,
});

describe("origineEnBaseGroupee", () => {
  const candidats = [
    { id: "a", submissionId: "s1" },
    { id: "b", submissionId: null },
    { id: "c", submissionId: "s1" },
    { id: "d", submissionId: null },
  ];

  it.each([true, false])("même résultat que origineEnBase (partisSeulement=%s)", async (p) => {
    base.lignes = [
      lien("a", 1),
      lien("a", 5),
      lien("b", 3, "failed"),
      retenu("s1", 2),
      lien("c", 9),
    ];
    const attendu = new Map<string, Date | null>();
    for (const c of candidats) {
      attendu.set(c.id, await origineEnBase(c.id, c.submissionId, { partisSeulement: p }));
    }
    base.appels = 0;
    const groupe = await origineEnBaseGroupee(candidats, { partisSeulement: p });
    expect(base.appels).toBe(2);
    for (const c of candidats) expect(groupe.get(c.id) ?? null).toEqual(attendu.get(c.id));
  });

  it("aucun candidat : aucune requête", async () => {
    base.appels = 0;
    expect((await origineEnBaseGroupee([])).size).toBe(0);
    expect(base.appels).toBe(0);
  });
});
