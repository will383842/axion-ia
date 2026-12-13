import { describe, expect, it } from "vitest";

import { totauxCommissions } from "../totaux-commissions";

const c = (statut: string, montantCents: number | null) => ({ statut, montantCents });

describe("totauxCommissions : la lecture commune de la liste et de la fiche", () => {
  it("dû = due + en attente de vigilance, versé = versée, le reste n'entre dans aucun total", () => {
    expect(
      totauxCommissions([
        c("due", 100),
        c("en_attente_vigilance", 20),
        c("versee", 5000),
        c("versee", 300),
        c("annulee", 9999),
        c("brouillon", 1),
      ]),
    ).toEqual({ commissionsDuesCents: 120, commissionsVerseesCents: 5300 });
  });
  it("un montant absent compte pour zéro ; aucune commission : zéro et zéro", () => {
    expect(totauxCommissions([c("due", null), c("versee", null)])).toEqual({
      commissionsDuesCents: 0,
      commissionsVerseesCents: 0,
    });
    expect(totauxCommissions([])).toEqual({ commissionsDuesCents: 0, commissionsVerseesCents: 0 });
  });
});
