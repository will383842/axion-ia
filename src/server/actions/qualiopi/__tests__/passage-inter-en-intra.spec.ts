/** Repasser une session en intra ferait nommer à ses pièces les salariés d'une autre entreprise. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ lire: vi.fn(), ecrire: vi.fn(), fusions: vi.fn(), hors: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    // Hors transaction, toute écriture est une faute : le témoin est `hors`.
    trainingSession: { update: (...a: unknown[]) => m.hors(...a) },
    $transaction: async (f: (tx: unknown) => unknown) =>
      f({
        trainingSession: {
          findUnique: (...a: unknown[]) => m.lire(...a),
          update: (...a: unknown[]) => m.ecrire(...a),
        },
        clientFusion: { findMany: (...a: unknown[]) => m.fusions(...a) },
      }),
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(async () => ({ userId: "u", role: "admin" })),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", () => ({
  assertDossierOuvert: async () => ({ ok: true, sessionId: null }),
}));

import { setSessionInterEntreprisesAction } from "@/server/actions/qualiopi/inter-entreprises";

const ID = "11111111-1111-4111-8111-111111111111";
const inscrit = (nom: string, clientId: string | null, statut = "planifiee") => ({
  clientId,
  statut,
  trainee: { nom, prenom: "Alex" },
});
const lue = (enrollments: unknown[], over = {}) =>
  m.lire.mockResolvedValue({ interEntreprises: true, clientId: "a", enrollments, ...over });
const passer = (interEntreprises: boolean) =>
  setSessionInterEntreprisesAction({ sessionId: ID, interEntreprises });

beforeEach(() => {
  vi.clearAllMocks();
  m.fusions.mockResolvedValue([]);
});

describe("setSessionInterEntreprisesAction", () => {
  it("🔴 inter → intra : refusé si un inscrit actif relève d'une autre entreprise", async () => {
    lue([inscrit("Dupont", "a"), inscrit("Durand", "b"), inscrit("Petit", null)]);
    const r = await passer(false);
    expect("error" in r && r.error).toContain("Alex Durand");
    expect("error" in r && r.error).not.toContain("Petit");
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("🔴 session sans client : un inscrit rattaché à une entreprise fait refuser", async () => {
    lue([inscrit("Durand", "b")], { clientId: null });
    expect("error" in (await passer(false))).toBe(true);
  });

  it("inter → intra : accepté (sans entreprise, ou sorti), écrit dans la transaction", async () => {
    lue([inscrit("Dupont", "a"), inscrit("Petit", null), inscrit("Durand", "b", "abandon")]);
    expect(await passer(false)).toEqual({ data: { sessionId: ID } });
    expect(m.ecrire).toHaveBeenCalledTimes(1);
    expect(m.hors).not.toHaveBeenCalled();
  });

  it("🔴 une fiche fusionnée dans celle du client n'est pas une autre entreprise", async () => {
    m.fusions.mockImplementation(async (q: { where: { absorbeId: { in: string[] } } }) =>
      q.where.absorbeId.in.includes("b") ? [{ absorbeId: "b", absorbantId: "a" }] : [],
    );
    lue([inscrit("Durand", "b")]);
    expect("data" in (await passer(false))).toBe(true);
  });

  it("intra → inter : aucun contrôle, comme avant", async () => {
    expect("data" in (await passer(true))).toBe(true);
    expect(m.lire).not.toHaveBeenCalled();
  });
});
