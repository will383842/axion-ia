// @vitest-environment node
// Export (art. 15) de l'apporteur : MÊME masque que l'espace, régime inconnu compris.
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
          details: { ville: "Villefictive", message: "Mon message" },
        },
      ],
    },
  },
}));

import { lireAccesDemandesContact } from "../acces-collaborateur";

const PRIS = new Date("2026-12-18T10:00:00Z");
const ligne = (p: Record<string, unknown>) => ({
  submissionId: "s1",
  creeAt: new Date("2026-12-18T09:00:00Z"),
  informe: "avec_coordonnees",
  rappelSouhaite: true,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  regime: null,
  repriseAt: null,
  appelPrisAt: null,
  ...p,
});
const NOMINATIF = ["Camille Démo", "0600000000", "camille@exemple.invalid", "Mon message"];
const export_ = async (p: Record<string, unknown>) => {
  h.lignes = [ligne(p)];
  return JSON.stringify(await lireAccesDemandesContact("a1", new Date(), null));
};

beforeEach(() => {
  h.lignes = [];
});

describe("export de l'apporteur : masque par régime", () => {
  it("sans régime : tout est exporté, comportement inchangé", async () => {
    const j = await export_({});
    for (const v of NOMINATIF) expect(j).toContain(v);
  });
  it("garde_v3 : rien de nominatif avant l'acceptation, tout après", async () => {
    const avant = await export_({ regime: "garde_v3" });
    for (const v of NOMINATIF) expect(avant).not.toContain(v);
    const apres = await export_({ regime: "garde_v3", rappelPersonneIssue: "acceptee" });
    for (const v of NOMINATIF) expect(apres).toContain(v);
  });
  it("appel_v4 : masqué sans appel pris, exporté appel pris", async () => {
    for (const v of NOMINATIF) expect(await export_({ regime: "appel_v4" })).not.toContain(v);
    const pris = await export_({ regime: "appel_v4", appelPrisAt: PRIS });
    for (const v of NOMINATIF) expect(pris).toContain(v);
  });
  it("régime INCONNU : rien de nominatif, même appel pris et issue acceptée", async () => {
    const j = await export_({
      regime: "regime_futur",
      appelPrisAt: PRIS,
      rappelPersonneIssue: "acceptee",
    });
    for (const v of NOMINATIF) expect(j).not.toContain(v);
  });
});
