import { describe, expect, it } from "vitest";
import {
  dateFinAffichee,
  dateFinAfficheeIso,
  finAutomatiqueIso,
} from "@/lib/seo/fin-annonce-affichee";

describe("date de fin affichée d'une offre", () => {
  it("sans date saisie : 31 décembre de l'année suivante, 23:59:59 heure de Paris", () => {
    expect(finAutomatiqueIso(new Date("2026-12-31T10:00:00Z"))).toBe("2027-12-31T23:59:59+01:00");
    expect(finAutomatiqueIso(new Date("2026-01-01T00:00:00Z"))).toBe("2027-12-31T23:59:59+01:00");
    expect(dateFinAffichee(null, new Date("2026-06-15T12:00:00Z")).toISOString()).toBe(
      "2027-12-31T22:59:59.000Z",
    );
  });

  it("avance seule chaque année", () => {
    expect(finAutomatiqueIso(new Date("2027-03-01T00:00:00Z"))).toBe("2028-12-31T23:59:59+01:00");
    expect(finAutomatiqueIso(new Date("2030-07-01T00:00:00Z"))).toBe("2031-12-31T23:59:59+01:00");
  });

  it("l'année est lue à Paris : le 31/12 à 23 h 30 UTC est déjà le 1er janvier à Paris", () => {
    expect(finAutomatiqueIso(new Date("2026-12-31T23:30:00Z"))).toBe("2028-12-31T23:59:59+01:00");
    expect(finAutomatiqueIso(new Date("2026-12-31T22:30:00Z"))).toBe("2027-12-31T23:59:59+01:00");
  });

  it("une date saisie garde la priorité, telle quelle", () => {
    const saisie = new Date("2026-09-30T00:00:00.000Z");
    expect(dateFinAffichee(saisie, new Date("2026-06-01T00:00:00Z"))).toBe(saisie);
    expect(dateFinAfficheeIso(saisie, new Date("2026-06-01T00:00:00Z"))).toBe(
      "2026-09-30T00:00:00.000Z",
    );
  });

  it("la date calculée et la date de la balise désignent le même instant", () => {
    const now = new Date("2026-12-31T10:00:00Z");
    expect(new Date(dateFinAfficheeIso(null, now)).getTime()).toBe(
      dateFinAffichee(null, now).getTime(),
    );
  });
});
