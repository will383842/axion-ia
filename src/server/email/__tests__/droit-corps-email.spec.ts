// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { peutOuvrirPieceJointe } from "@/server/qualiopi/documents/acces-piece";
import { ROLES_ADMIN } from "@/server/auth/habilitations";
import { GABARITS_APPORTEUR_ARGENT, refusCorpsApporteur } from "../droit-corps-email";

vi.mock("@/auth", () => ({ auth: async () => null }));

describe("corps des e-mails d'apporteur : le même droit que leurs pièces", () => {
  it.each([...ROLES_ADMIN, null, "inconnu"])("rôle %s", (role) => {
    const autorise = refusCorpsApporteur("apporteur-releve", role) === null;
    for (const r2Key of ["apporteurs/autofactures/a/n.pdf", "apporteurs/releves/a/n.pdf"]) {
      expect(peutOuvrirPieceJointe(role, { r2Key })).toBe(autorise);
    }
    for (const g of GABARITS_APPORTEUR_ARGENT) {
      expect(refusCorpsApporteur(g, role) === null).toBe(autorise);
    }
  });
});
