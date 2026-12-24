import { describe, expect, it } from "vitest";

import { commandesSoldees, etatDeLaCommande, type FactureDeCommande } from "../commandes";

const f = (o: Partial<FactureDeCommande> & { id: string }): FactureDeCommande => ({
  devisId: "D1",
  statut: "payee",
  avoirDeId: null,
  montantHtCents: 100_000,
  emiseAt: new Date("2026-09-01T00:00:00Z"),
  ...o,
});

describe("commande soldée : la commission attend les 100 %", () => {
  it("un acompte payé seul, solde encore dû : aucune commande soldée", () => {
    const r = commandesSoldees([
      f({ id: "A", montantHtCents: 60_000 }),
      f({ id: "S", statut: "emise", montantHtCents: 140_000 }),
    ]);
    expect(r).toEqual([]);
  });

  it("acompte en retard ou partiellement payé : pas soldée non plus", () => {
    expect(
      commandesSoldees([f({ id: "A" }), f({ id: "S", statut: "partiellement_payee" })]),
    ).toEqual([]);
    expect(commandesSoldees([f({ id: "A" }), f({ id: "S", statut: "en_retard" })])).toEqual([]);
  });

  it("acompte + solde payés : UNE commande, calculée sur le total HT facturé", () => {
    const r = commandesSoldees([
      f({ id: "A", montantHtCents: 60_000, emiseAt: new Date("2026-09-01T00:00:00Z") }),
      f({ id: "S", montantHtCents: 140_000, emiseAt: new Date("2026-09-20T00:00:00Z") }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]!.totalHtCents).toBe(200_000);
    expect(r[0]!.factureIds.sort()).toEqual(["A", "S"]);
    expect(r[0]!.factureCleId).toBe("S");
  });

  it("une facture brouillon ou annulée de la commande ne bloque pas le solde", () => {
    const r = commandesSoldees([
      f({ id: "A" }),
      f({ id: "X", statut: "annulee" }),
      f({ id: "B", statut: "brouillon" }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]!.totalHtCents).toBe(100_000);
  });

  it("avoir : vient en déduction du total HT facturé", () => {
    const r = commandesSoldees([
      f({ id: "A", montantHtCents: 200_000 }),
      f({ id: "AV", avoirDeId: "A", montantHtCents: -50_000, statut: "emise" }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]!.totalHtCents).toBe(150_000);
    expect(r[0]!.factureIds).toEqual(["A"]);
  });

  it("avoir qui annule toute la commande : plus de commission", () => {
    expect(
      commandesSoldees([
        f({ id: "A", montantHtCents: 100_000 }),
        f({ id: "AV", avoirDeId: "A", montantHtCents: -100_000 }),
      ]),
    ).toEqual([]);
  });

  it("factures sans devis : traitées une par une", () => {
    const r = commandesSoldees([
      f({ id: "L1", devisId: null, montantHtCents: 10_000 }),
      f({ id: "L2", devisId: null, montantHtCents: 20_000, statut: "emise" }),
      f({ id: "L3", devisId: null, montantHtCents: 30_000 }),
    ]);
    expect(r.map((c) => [c.factureCleId, c.totalHtCents]).sort()).toEqual([
      ["L1", 10_000],
      ["L3", 30_000],
    ]);
  });

  it("deux devis distincts : deux commandes indépendantes", () => {
    const r = commandesSoldees([
      f({ id: "A", devisId: "D1" }),
      f({ id: "B", devisId: "D2", statut: "emise" }),
    ]);
    expect(r.map((c) => c.devisId)).toEqual(["D1"]);
  });
});

describe("commande soldée : comparée au total du devis accepté", () => {
  const totaux = (n: number) => new Map([["D1", n]]);

  it("acompte payé, aucune facture de solde (brouillon ignoré) : rien", () => {
    expect(
      commandesSoldees(
        [
          f({ id: "A", montantHtCents: 60_000 }),
          f({ id: "S", statut: "brouillon", montantHtCents: 140_000 }),
        ],
        totaux(200_000),
      ),
    ).toEqual([]);
  });

  it("acompte seul payé, solde jamais créé : rien", () => {
    expect(commandesSoldees([f({ id: "A", montantHtCents: 60_000 })], totaux(200_000))).toEqual([]);
  });

  it("acompte + solde payés : une commission sur le total", () => {
    const r = commandesSoldees(
      [f({ id: "A", montantHtCents: 60_000 }), f({ id: "S", montantHtCents: 140_000 })],
      totaux(200_000),
    );
    expect(r).toHaveLength(1);
    expect(r[0]!.totalHtCents).toBe(200_000);
  });

  it("solde émis mais impayé : rien", () => {
    expect(
      commandesSoldees(
        [
          f({ id: "A", montantHtCents: 60_000 }),
          f({ id: "S", statut: "emise", montantHtCents: 140_000 }),
        ],
        totaux(200_000),
      ),
    ).toEqual([]);
  });

  it("devis modifié à la hausse après l'acompte : la commande attend la facture du complément", () => {
    expect(commandesSoldees([f({ id: "A", montantHtCents: 200_000 })], totaux(250_000))).toEqual(
      [],
    );
  });

  it("devis modifié à la baisse : le facturé dépasse le total, la commande est soldée", () => {
    expect(
      commandesSoldees([f({ id: "A", montantHtCents: 200_000 })], totaux(150_000)),
    ).toHaveLength(1);
  });

  it("factures sans devis : une par une, comportement inchangé", () => {
    const r = commandesSoldees(
      [f({ id: "L1", devisId: null, montantHtCents: 10_000 })],
      totaux(999),
    );
    expect(r.map((c) => c.factureCleId)).toEqual(["L1"]);
  });
});

describe("commande soldée : solde annulé par avoir puis refait", () => {
  const totaux = new Map([["D1", 200_000]]);
  const acompte = f({ id: "A", montantHtCents: 60_000 });
  const solde = f({
    id: "S",
    statut: "emise",
    montantHtCents: 140_000,
    emiseAt: new Date("2026-09-20T00:00:00Z"),
  });
  const avoir = (o: Partial<FactureDeCommande> = {}) =>
    f({ id: "AV", avoirDeId: "S", statut: "emise", montantHtCents: -140_000, ...o });
  const refait = f({
    id: "S2",
    montantHtCents: 140_000,
    emiseAt: new Date("2026-09-25T00:00:00Z"),
  });

  it("acompte payé, solde annulé par avoir, refait et payé : UNE commande, clé = solde refait", () => {
    const r = commandesSoldees([acompte, solde, avoir(), refait], totaux);
    expect(r).toHaveLength(1);
    expect(r[0]!.factureCleId).toBe("S2");
    expect(r[0]!.factureIds).toEqual(["A", "S2"]);
    expect(r[0]!.totalHtCents).toBe(200_000);
    expect(r[0]!.baseSignatureCents).toBe(200_000);
    expect(r[0]!.baseApresAvoirsCents).toBe(200_000);
  });

  it("acompte seul et solde annulé : devis non atteint, rien", () => {
    expect(commandesSoldees([acompte, solde, avoir()], totaux)).toEqual([]);
  });

  it("solde partiellement annulé et impayé : bloque toujours", () => {
    expect(
      commandesSoldees([acompte, solde, avoir({ montantHtCents: -40_000 }), refait], totaux),
    ).toEqual([]);
  });

  it("avoir en brouillon : le solde bloque toujours", () => {
    expect(
      commandesSoldees([acompte, solde, avoir({ statut: "brouillon" }), refait], totaux),
    ).toEqual([]);
  });

  it("avoir annulé : le solde bloque toujours", () => {
    expect(
      commandesSoldees([acompte, solde, avoir({ statut: "annulee" }), refait], totaux),
    ).toEqual([]);
  });

  it("facture sans devis entièrement annulée : aucune commande", () => {
    expect(commandesSoldees([{ ...solde, devisId: null }, avoir()])).toEqual([]);
  });

  it.each(["brouillon", "annulee"])("avoir %s sur une facture impayée : en attente", (statut) => {
    const e = etatDeLaCommande([acompte, solde], [avoir({ statut })], 200_000);
    expect(e.enAttente).toBe(true);
  });

  it("facture payée avec avoir total, à côté d'une autre payée : reste dans la commande", () => {
    const r = commandesSoldees([acompte, { ...solde, statut: "payee" }, avoir(), refait], totaux);
    expect(r).toHaveLength(1);
    expect(r[0]!.factureIds).toEqual(["A", "S", "S2"]);
  });

  it("solde annulé par deux avoirs partiels : exclu", () => {
    const r = commandesSoldees(
      [
        acompte,
        solde,
        avoir({ montantHtCents: -40_000 }),
        avoir({ id: "AV2", montantHtCents: -100_000 }),
        refait,
      ],
      totaux,
    );
    expect(r.map((c) => c.factureIds)).toEqual([["A", "S2"]]);
  });

  it.each(["partiellement_payee", "en_retard"])("solde %s avec avoir total : exclu", (statut) => {
    const r = commandesSoldees([acompte, { ...solde, statut }, avoir(), refait], totaux);
    expect(r.map((c) => c.factureIds)).toEqual([["A", "S2"]]);
  });
});
