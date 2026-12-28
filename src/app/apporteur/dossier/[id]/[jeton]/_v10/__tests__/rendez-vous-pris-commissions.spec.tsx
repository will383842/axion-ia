// N8, nouvel espace : « Mes commissions » dit « Rendez-vous pris », comme « Mes entreprises ».
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { texteDeLEntreprise } from "../commissions/LigneCommission";

const base = {
  presenteeLe: new Date("2026-10-03T08:00:00Z"),
  etat: "reservee",
  valideeLe: null,
} as const;

describe("Mes commissions, rendez-vous pris", () => {
  it.each([new Date("2026-12-02T12:00:00Z"), null])("terme %s", (jusquAu) => {
    expect(texteDeLEntreprise({ ...base, jusquAu, rendezVousPris: true })).toBe(
      "Réservée · Rendez-vous pris",
    );
  });
  it("sans rendez-vous : la date, comme avant", () => {
    expect(texteDeLEntreprise({ ...base, jusquAu: new Date("2026-12-02T12:00:00Z") })).toBe(
      "Réservée jusqu'au 2 décembre 2026",
    );
  });
});
