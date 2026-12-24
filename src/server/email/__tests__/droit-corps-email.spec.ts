// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { peutOuvrirPieceJointe } from "@/server/qualiopi/documents/acces-piece";
import { ROLES_ADMIN } from "@/server/auth/habilitations";
import {
  GABARITS_APPORTEUR_ARGENT,
  GABARITS_APPORTEUR_LIBRES,
  refusCorpsApporteur,
  refusCorpsEmail,
} from "../droit-corps-email";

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

describe("e-mails aux formateurs indépendants : super-administrateur seul, comme l'aperçu", () => {
  it.each(["formateur-virement-fait", "formateur-trop-percu", "formateur-facture-rectifiee"])(
    "%s",
    (gabarit) => {
      for (const role of [...ROLES_ADMIN, null, "inconnu"]) {
        expect(refusCorpsEmail(gabarit, {}, role) === null).toBe(role === "super_admin");
      }
    },
  );
});

describe("classement des gabarits « apporteur- »", () => {
  const source = readFileSync("src/server/queue/types.ts", "utf8");
  const union = source.slice(source.indexOf("export type EmailJobName"));
  const noms = [...union.slice(0, union.indexOf(";\n")).matchAll(/^\s*\| "([^"]+)"/gm)]
    .map((m) => m[1] ?? "")
    .filter((n) => n.startsWith("apporteur-"));

  it("chaque nom est gardé ou libre, une fois, sans nom mort", () => {
    const classes = [...GABARITS_APPORTEUR_ARGENT, ...Object.keys(GABARITS_APPORTEUR_LIBRES)];
    expect(noms.length).toBeGreaterThan(0);
    expect([...classes].sort()).toEqual([...noms].sort());
  });

  it("le manquement et le régime de TVA sont gardés", () => {
    for (const g of ["apporteur-manquement", "apporteur-regime-tva"]) {
      expect(refusCorpsApporteur(g, "editor")).not.toBeNull();
    }
  });
});
