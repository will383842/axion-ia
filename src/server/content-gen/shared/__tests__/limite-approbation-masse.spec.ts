import { describe, expect, it } from "vitest";
import { CHEMINS_NOTIFIES } from "@/lib/indexnow-chemins";
import {
  LIMITE_APPROBATION_MASSE,
  messageConfirmationApprobationMasse,
} from "../limite-approbation-masse";

describe("approbation en masse", () => {
  it("est plafonnée à 20 et la confirmation le dit, avec la mention « relues »", () => {
    expect(LIMITE_APPROBATION_MASSE).toBe(20);
    const m = messageConfirmationApprobationMasse();
    expect(m).toContain("20");
    expect(m).toContain("considérées comme relues par un humain");
  });
});

describe("IndexNow", () => {
  it("ne notifie aucune URL /en (version anglaise désactivée)", () => {
    expect(
      (CHEMINS_NOTIFIES as readonly string[]).filter((p) => p === "/en" || p.startsWith("/en/")),
    ).toEqual([]);
  });
});
