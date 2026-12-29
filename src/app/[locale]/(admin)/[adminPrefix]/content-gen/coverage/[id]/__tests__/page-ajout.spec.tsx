// La page de la fiche : lecture du nombre dans l'adresse, rôle exigé avant les montants, erreurs dites.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  lireAjout: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  getCampaign: async () => ({ id: "c1" }),
}));
vi.mock("@/server/actions/content-gen/_auth", () => ({ requireAdmin: h.requireAdmin }));
vi.mock("@/server/actions/content-gen/_roles", () => ({
  traduireErreurAction: () => "Accès refusé.",
}));
vi.mock("@/server/content-gen/campaigns/ajout", () => ({ lireAjout: h.lireAjout }));
vi.mock("../_v2/CoverageDetailV2", () => ({ CoverageDetailV2: () => null }));

import CampaignDetailPage from "../page";

async function ajoutMontre(ajouter?: string): Promise<unknown> {
  const page = await CampaignDetailPage({
    params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", id: "c1" }),
    searchParams: Promise.resolve(ajouter === undefined ? {} : { ajouter }),
  });
  return (page.props as { children: Array<{ props: { ajout: unknown } }> }).children[1]!.props
    .ajout;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.requireAdmin.mockResolvedValue({});
  h.lireAjout.mockResolvedValue({ ok: true });
});

describe("fiche campagne : ?ajouter=", () => {
  it("sans demande : ni montants ni message", async () => {
    expect(await ajoutMontre()).toBeNull();
    expect(h.lireAjout).not.toHaveBeenCalled();
  });

  it("nombre valable : les montants de ce nombre", async () => {
    expect(await ajoutMontre("50")).toEqual({ ok: true });
    expect(h.lireAjout).toHaveBeenCalledWith({}, "c1", 50, expect.any(Date));
  });

  it.each(["", "0", "-5", "2.5", "5000", "abc"])("« %s » : message clair", async (v) => {
    expect(await ajoutMontre(v)).toMatchObject({
      ok: false,
      message: expect.stringContaining("un nombre entier de 1 à 1000"),
    });
    expect(h.lireAjout).not.toHaveBeenCalled();
  });

  it("rôle refusé : aucun montant lu", async () => {
    h.requireAdmin.mockRejectedValue(new Error("forbidden"));
    expect(await ajoutMontre("50")).toEqual({ ok: false, message: "Accès refusé." });
    expect(h.lireAjout).not.toHaveBeenCalled();
  });
});
