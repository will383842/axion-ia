import { describe, expect, it } from "vitest";

import { pointProvisoireEncoreValide } from "../provisoires-departement";

const ECHEANCE = new Date("2027-03-16T09:00:00.000Z");

describe("pointProvisoireEncoreValide : la fin des 90 jours se relit à chaque lecture", () => {
  const p = { provisoireJusquau: ECHEANCE.toISOString() };
  it("juste avant l'échéance : visible", () => {
    expect(pointProvisoireEncoreValide(p, new Date(ECHEANCE.getTime() - 1))).toBe(true);
  });
  it("à l'échéance exacte : visible (même borne stricte que etatPublic)", () => {
    expect(pointProvisoireEncoreValide(p, ECHEANCE)).toBe(true);
  });
  it("juste après l'échéance : retiré", () => {
    expect(pointProvisoireEncoreValide(p, new Date(ECHEANCE.getTime() + 1))).toBe(false);
  });
  it("sans échéance (collaborateur publié) : toujours visible", () => {
    expect(pointProvisoireEncoreValide({}, ECHEANCE)).toBe(true);
  });
});
