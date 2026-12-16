// @vitest-environment node

/**
 * [E8a] `utm_term` d'une réservation est rangé (lecteur avant émetteur).
 */
import { describe, expect, it } from "vitest";

import {
  estColonneTypeRendezVousAbsente,
  sansColonnesTypeRendezVous,
  utmDuTracking,
} from "../type-rendez-vous";

describe("utm_term est rangé", () => {
  it("(1) utmDuTracking lit utm_term", () => {
    expect(utmDuTracking({ tracking: { utm_term: "equipe-marie-lyon" } }).utmTerm).toBe(
      "equipe-marie-lyon",
    );
    expect(utmDuTracking({ tracking: {} }).utmTerm).toBeNull();
  });

  it("(2) la valeur est coupée à 100", () => {
    const r = utmDuTracking({ tracking: { utm_term: "a".repeat(150) } }).utmTerm;
    expect(r).toHaveLength(100);
  });

  it("(3) une colonne utm_term absente est reconnue (fenêtre app/worker)", () => {
    expect(estColonneTypeRendezVousAbsente({ message: 'column "utm_term" does not exist' })).toBe(
      true,
    );
    expect(estColonneTypeRendezVousAbsente({ code: "P2002", message: "utm_term" })).toBe(false);
  });

  it("(3 bis) la réécriture sans les colonnes retire utmTerm", () => {
    const d = sansColonnesTypeRendezVous({ utmContent: "x", utmTerm: "y", utmSource: "s" });
    expect(d).toEqual({ utmSource: "s" });
  });

  it("(4) l'enrichissement n'écrase pas un utmTerm déjà rempli", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/server/calendly/enrich.ts", "utf8");
    expect(src).toContain('if (row.utmTerm == null && utm.utmTerm) data["utmTerm"] = utm.utmTerm;');
  });
});
