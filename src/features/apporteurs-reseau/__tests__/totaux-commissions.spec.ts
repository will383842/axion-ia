import { describe, expect, it } from "vitest";

import { assemblerStats, type CommissionStat } from "../stats-espace";
import { totauxCommissions } from "../totaux-commissions";

const c = (statut: string, montantCents: number | null) => ({
  statut,
  montantCents,
  activite: "formation",
  verseeAt: null,
  releveMois: null,
});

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

describe("« Versé » : la même définition que l'espace apporteur", () => {
  const le = new Date("2026-12-05T09:00:00Z");
  const l = (statut: string, montantCents: number, o: Partial<CommissionStat> = {}) => ({
    presentationId: null,
    presentationApporteurId: null,
    parrainage: false,
    activite: "formation",
    palier: null,
    statut,
    montantCents,
    verseeAt: le,
    releveMois: "2026-12",
    ...o,
  });
  const lignes = [
    l("versee", 90_000),
    // Déduite : imputée et soldée.
    l("reprise", -20_000, { activite: "reprise" }),
    // Pas encore imputée, pas encore soldée, neutralisation d'une ligne jamais versée : rien à déduire.
    l("reprise", -1_000, { activite: "reprise", releveMois: null }),
    l("reprise", -2_000, { activite: "reprise", verseeAt: null }),
    l("reprise", -4_000, { activite: "neutralisation" }),
  ];

  it("déduit les seules reprises déduites, comme « Mon activité »", () => {
    const console_ = totauxCommissions(lignes).commissionsVerseesCents;
    expect(console_).toBe(70_000);
    expect(assemblerStats("a", le, 3, [], [], lignes, false).verseCentsPeriode).toBe(console_);
  });
  it("peut être négatif, jamais ramené à zéro", () => {
    expect(
      totauxCommissions([l("reprise", -500, { activite: "reprise" })]).commissionsVerseesCents,
    ).toBe(-500);
  });
});
