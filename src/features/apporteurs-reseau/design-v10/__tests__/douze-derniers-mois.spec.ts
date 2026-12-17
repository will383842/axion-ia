import { describe, expect, it } from "vitest";

import { douzeDerniersMois } from "../douze-derniers-mois";

const MAINTENANT = new Date("2026-12-10T10:00:00Z");
const versee = (cents: number, at: string | null, statut = "versee") => ({
  statut,
  montantCents: cents,
  verseeAt: at ? new Date(at) : null,
});

describe("douzeDerniersMois (module pur)", () => {
  it("douze mois, le dernier est le mois courant, le premier est janvier 2026", () => {
    const m = douzeDerniersMois([], null, MAINTENANT);
    expect(m).toHaveLength(12);
    expect(m[0]?.cle).toBe("2026-01");
    expect(m[11]?.cle).toBe("2026-12");
  });
  it("somme les versements par mois de Paris ; ignore le non versé, sans date ou sans montant", () => {
    const m = douzeDerniersMois(
      [
        versee(100, "2026-10-05T10:00:00Z"),
        versee(250, "2026-10-20T10:00:00Z"),
        versee(700, "2026-10-31T23:30:00Z"),
        versee(999, null),
        versee(888, "2026-10-05T10:00:00Z", "due"),
        { statut: "versee", montantCents: null, verseeAt: new Date("2026-10-05T10:00:00Z") },
      ],
      null,
      MAINTENANT,
    );
    expect(m.find((x) => x.cle === "2026-10")?.cents).toBe(350);
    expect(m.find((x) => x.cle === "2026-11")?.cents).toBe(700);
  });
  it("avant l'arrivée de la personne : pas de valeur", () => {
    const m = douzeDerniersMois([], new Date("2026-03-14T10:00:00Z"), MAINTENANT);
    expect(m.find((x) => x.cle === "2026-02")?.cents).toBeNull();
    expect(m.find((x) => x.cle === "2026-03")?.cents).toBe(0);
  });
});
