// Contrat terminé et tout versé : la page des factures ne s'ouvre que dans le nouvel espace, et s'il y a
// des factures. Et le droit gardé à la fin du contrat n'est pas dit « Expirée ».
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ count: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { commissionApporteur: { count: h.count } } }));

import { assemblerEspaceCommissions } from "../espace-commissions-assemblage";
import { facturesAGarder } from "../espace-solde";

beforeEach(() => {
  h.count.mockReset();
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  vi.stubEnv("APPORTEUR_MES_COMMISSIONS_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("facturesAGarder", () => {
  it("nouvel espace et au moins une facture, de CET apporteur", async () => {
    h.count.mockResolvedValue(2);
    expect(await facturesAGarder("aaa")).toBe(true);
    expect(h.count.mock.calls[0]?.[0]).toEqual({
      where: { apporteurId: "aaa", autofactureNumero: { not: null } },
    });
  });

  it("aucune facture : la page reste neutre", async () => {
    h.count.mockResolvedValue(0);
    expect(await facturesAGarder("aaa")).toBe(false);
  });

  it.each(["APPORTEUR_ESPACE_V10_ENABLED", "APPORTEUR_MES_COMMISSIONS_ENABLED"])(
    "%s éteint : rien, et aucune lecture",
    async (nom) => {
      vi.stubEnv(nom, "false");
      expect(await facturesAGarder("aaa")).toBe(false);
      expect(h.count).not.toHaveBeenCalled();
    },
  );
});

describe("droit gardé à la fin du contrat (M10)", () => {
  const fin = new Date("2027-02-04T23:00:00Z");
  const vue = (plus: Record<string, unknown>) =>
    assemblerEspaceCommissions({
      apporteurId: "aaa",
      regimeTva: "assujetti",
      maintenant: new Date("2027-03-01T10:00:00Z"),
      presentations: [
        {
          id: "p1",
          denomination: "Atelier Inventé",
          recueAt: new Date("2027-01-05T10:00:00Z"),
          statut: "terminee",
          contactEnvoyeAt: new Date("2027-01-06T10:00:00Z"),
          protegeeJusquAt: fin,
          confirmeeAt: new Date("2027-02-04T11:00:00Z"),
          apporteur: { resilieAt: fin },
          ...plus,
        },
      ],
      reservations: [],
      commissions: [],
      tronque: false,
    }).entreprises[0];

  it("confirmée avant la fin, coupée à la fin : droit gardé", () => {
    expect(vue({})?.droitGarde).toBe(true);
  });

  it.each([
    ["sans confirmation", { confirmeeAt: null }],
    ["terme échu avant la fin du contrat", { protegeeJusquAt: new Date("2027-02-01T10:00:00Z") }],
    ["contrat en cours", { apporteur: { resilieAt: null } }],
  ])("%s : « Expirée », comme avant", (_cas, plus) => {
    expect(vue(plus)?.droitGarde).toBeUndefined();
  });
});
