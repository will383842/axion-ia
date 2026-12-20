/**
 * @vitest-environment node
 */
// Régime de l'offre non accepté : l'écran et l'export de « Ma page » ne montrent aucune coordonnée du client.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ demandes: { findMany: vi.fn() }, subs: { findMany: vi.fn() } }));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: m.demandes, submission: m.subs },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "equipe.acces_demandes_contact" },
  interrupteurEquipeActif: vi.fn(),
}));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));

import { lireAccesDemandesContact } from "@/server/equipe/demandes/acces-collaborateur";

function ligne(regime: string | null, issue: string | null) {
  return {
    submissionId: "s1",
    creeAt: new Date("2026-12-01T10:00:00Z"),
    informe: "avec_coordonnees",
    rappelSouhaite: true,
    regime,
    rappelPersonneAt: null,
    rappelPersonneIssue: issue,
    secondEssaiAt: null,
    secondEssaiIssue: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.subs.findMany.mockResolvedValue([
    {
      id: "s1",
      companyName: "Société Test",
      siret: "12345678900012",
      contactName: "Jeanne Martin",
      contactPhone: "0600000000",
      contactEmail: "jeanne@example.org",
      details: { ville: "Lyon", message: "Bonjour" },
    },
  ]);
});

describe("lireAccesDemandesContact · régime de l'offre", () => {
  it("masque nom, téléphone, e-mail et message tant que l'offre n'est pas acceptée", async () => {
    m.demandes.findMany.mockResolvedValue([ligne("garde_v3", null)]);
    const [d] = (await lireAccesDemandesContact("a1", new Date(), null)).demandes;
    expect(d?.entreprise).toBeNull();
    expect(JSON.stringify(d)).not.toMatch(/Société Test|12345678900012/);
    expect(d?.contact).toBeNull();
    expect(d?.telephone).toBeNull();
    expect(d?.email).toBeNull();
    expect(d?.message).toBeNull();
    expect(d?.ville).toBeNull(); // texte libre du client : ni affichée ni exportée avant la prise
  });

  it("montre les coordonnées une fois l'offre acceptée", async () => {
    m.demandes.findMany.mockResolvedValue([ligne("garde_v3", "acceptee")]);
    const [d] = (await lireAccesDemandesContact("a1")).demandes;
    expect(d?.entreprise).toBe("Société Test");
    expect(d?.contact).toBe("Jeanne Martin");
    expect(d?.email).toBe("jeanne@example.org");
    expect(d?.message).toBe("Bonjour");
  });

  it("hors régime de l'offre : comportement inchangé", async () => {
    m.demandes.findMany.mockResolvedValue([ligne(null, null)]);
    const [d] = (await lireAccesDemandesContact("a1")).demandes;
    expect(d?.telephone).toBe("0600000000");
  });
});
