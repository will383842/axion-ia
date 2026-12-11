import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import {
  ALERTE_NON_RECONTACTE_MINUTES_OUVREES,
  FENETRE_RAPPEL_MINUTES_OUVREES,
  finFenetreRappel,
  limiteRappelAxion,
} from "@/lib/equipe/fenetre-rappel";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date invalide : ${local}`);
  return d;
};

describe("fenêtre de rappel", () => {
  it("T-C4 : constantes figées (les changer est une décision de Will)", () => {
    expect(FENETRE_RAPPEL_MINUTES_OUVREES).toBe(240);
    expect(ALERTE_NON_RECONTACTE_MINUTES_OUVREES).toBe(120);
  });

  it("T-C1 : finFenetreRappel, lundi 10 h 05 → 14 h 05 (13:05Z)", () => {
    expect(finFenetreRappel(paris("2026-12-07T10:05")).toISOString()).toBe(
      "2026-12-07T13:05:00.000Z",
    );
  });

  it("T-C1 : finFenetreRappel, vendredi 18 h 30 → lundi 12 h 30 (11:30Z)", () => {
    expect(finFenetreRappel(paris("2026-12-11T18:30")).toISOString()).toBe(
      "2026-12-14T11:30:00.000Z",
    );
  });

  it("T-C3 : fenêtre finie lundi 14 h 05 → alerte à 16 h 05", () => {
    expect(limiteRappelAxion(paris("2026-12-07T14:05")).toISOString()).toBe(
      paris("2026-12-07T16:05").toISOString(),
    );
  });

  it("T-C3 : demande sans fenêtre lundi 18 h 30 → alerte mardi 10 h 30", () => {
    expect(limiteRappelAxion(paris("2026-12-07T18:30")).toISOString()).toBe(
      paris("2026-12-08T10:30").toISOString(),
    );
  });
});
