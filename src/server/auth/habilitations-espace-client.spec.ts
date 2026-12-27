// @vitest-environment node
/** Acte `gerer_espace_client` (ADR 0086, lot L5) : ouvrir ou fermer l'espace d'une entreprise. */
import { describe, expect, it } from "vitest";

import { HABILITATIONS, MOTIF_REFUS, peutEngager, ROLES_ADMIN } from "./habilitations";

describe("acte gerer_espace_client", () => {
  it.each(ROLES_ADMIN)("rôle « %s »", (role) => {
    expect(peutEngager(role, "gerer_espace_client")).toBe(["super_admin", "admin"].includes(role));
  });

  it("liste exacte, rôle inconnu refusé, motif lisible", () => {
    expect([...HABILITATIONS.gerer_espace_client].sort()).toEqual(["admin", "super_admin"]);
    for (const r of [undefined, null, "", "Admin"]) {
      expect(peutEngager(r, "gerer_espace_client")).toBe(false);
    }
    expect(MOTIF_REFUS.gerer_espace_client).toMatch(/administrateurs/);
  });
});
