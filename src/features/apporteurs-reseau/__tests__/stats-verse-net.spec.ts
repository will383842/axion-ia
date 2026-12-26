// « Versé » net des reprises déduites : brut et reprises en détail, mois négatif possible.
// Deux apporteurs, montants INVENTÉS.
import { describe, expect, it } from "vitest";

import { assemblerStats, detailReprises, montantSigne, type CommissionStat } from "../stats-espace";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const AUTRE = "bbbbbbbb-0000-4000-8000-000000000002";
const NOW = new Date("2026-11-15T12:00:00Z");

const comm = (o: Partial<CommissionStat>): CommissionStat => ({
  presentationId: "p1",
  presentationApporteurId: MOI,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "versee",
  verseeAt: new Date("2026-10-05T10:00:00Z"),
  releveMois: "2026-10",
  ...o,
});

const reprise = (o: Partial<CommissionStat> = {}) =>
  comm({
    activite: "reprise",
    statut: "reprise",
    montantCents: -3_000,
    verseeAt: new Date("2026-11-05T10:00:00Z"),
    releveMois: "2026-11",
    ...o,
  });

const vue = (c: CommissionStat[]) => assemblerStats(MOI, NOW, 6, [], [], c, false);
const mois = (v: ReturnType<typeof vue>, cle: string) => v.mois.find((m) => m.cle === cle);

describe("« Versé » après reprises", () => {
  it("reprise après versement : net = brut moins reprise, détail gardé", () => {
    const v = vue([comm({}), reprise()]);
    expect(v.verseBrutCentsPeriode).toBe(10_000);
    expect(v.reprisesCentsPeriode).toBe(3_000);
    expect(v.verseCentsPeriode).toBe(7_000);
    expect(v.parType).toEqual([{ libelle: "Formation", cents: 10_000, nombre: 1 }]);
  });

  it("mois où la reprise dépasse les versements : négatif, jamais ramené à zéro", () => {
    const v = vue([comm({}), reprise()]);
    expect(mois(v, "2026-11")).toMatchObject({ verseCents: -3_000, reprisesCents: 3_000 });
    expect(mois(v, "2026-10")?.verseCents).toBe(10_000);
    expect(v.maxVerseCents).toBe(10_000);
    const seule = vue([reprise()]);
    expect(seule.verseCentsPeriode).toBe(-3_000);
    expect(seule.maxVerseCents).toBe(3_000);
    expect(seule.vide).toBe(false);
  });

  it("ne déduit ni une reprise pas encore imputée ou soldée, ni une neutralisation", () => {
    const v = vue([
      comm({}),
      reprise({ releveMois: null, verseeAt: null }),
      reprise({ verseeAt: null }),
      // Datée mais pas imputée : la condition « imputée » à elle seule.
      reprise({ releveMois: null }),
      reprise({ activite: "neutralisation" }),
    ]);
    expect(v.verseCentsPeriode).toBe(10_000);
    expect(v.reprisesCentsPeriode).toBe(0);
  });

  it("la reprise d'un autre apporteur ne retire rien", () => {
    const v = vue([comm({}), reprise({ presentationApporteurId: AUTRE })]);
    expect(v.verseCentsPeriode).toBe(10_000);
    expect(v.reprisesCentsPeriode).toBe(0);
  });

  it("dit un montant négatif en toutes lettres", () => {
    const dire = (c: number) => `${c / 100} €`;
    expect(montantSigne(-3_000, dire)).toBe("moins 30 €");
    expect(montantSigne(3_000, dire)).toBe("30 €");
    expect(detailReprises(10_000, 3_000, dire)).toBe("100 € avant déductions, 30 € déduits");
  });
});
