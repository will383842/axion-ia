// @vitest-environment node
// « Ma page » et son export : le numéro du client n'est montré que s'il a accepté d'être rappelé (régime appel),
// comme sur la carte d'appel. Les anciennes demandes gardent leur comportement.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lignes: [] as Array<Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "k" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: async () => h.lignes },
    submission: {
      findMany: async () => [
        {
          id: "s1",
          companyName: "Atelier Démo",
          contactName: "Camille Démo",
          contactPhone: "0600000000",
          contactEmail: "camille@exemple.invalid",
          details: {},
        },
      ],
    },
  },
}));

import { lireAccesDemandesContact } from "../acces-collaborateur";

const NOW = new Date("2026-12-18T12:00:00Z");
const ligne = (p: Record<string, unknown>) => ({
  submissionId: "s1",
  creeAt: new Date("2026-12-18T09:00:00Z"),
  informe: "avec_coordonnees",
  rappelSouhaite: true,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  regime: "appel_v4",
  repriseAt: null,
  appelPrisAt: new Date("2026-12-18T10:00:00Z"),
  appelJusquAt: new Date("2026-12-18T14:00:00Z"),
  appelContactId: null,
  ...p,
});
const lire = async (p: Record<string, unknown>, plafond: number | null = 200) => {
  h.lignes = [ligne(p)];
  return JSON.stringify(await lireAccesDemandesContact("a1", NOW, plafond));
};

beforeEach(() => {
  h.lignes = [];
});

describe("numéro du client selon son accord pour être rappelé", () => {
  it("appel_v4 sans accord : ni dans la page ni dans l'export, le reste est montré", async () => {
    for (const plafond of [200, null]) {
      const j = await lire({ rappelSouhaite: false }, plafond);
      expect(j).not.toContain("0600000000");
      expect(j).toContain("camille@exemple.invalid");
    }
  });
  it("appel_v4 avec accord : numéro montré", async () => {
    expect(await lire({})).toContain("0600000000");
    expect(await lire({}, null)).toContain("0600000000");
  });
  it("ancienne demande (sans régime, garde_v3) sans accord noté : comportement gardé", async () => {
    expect(await lire({ regime: null, rappelSouhaite: false })).toContain("0600000000");
    expect(
      await lire({ regime: "garde_v3", rappelSouhaite: false, rappelPersonneIssue: "acceptee" }),
    ).toContain("0600000000");
  });
});
