/**
 * Mandat OPCO en session inter-entreprises : il ne liste que les salariés du mandant. Un inscrit
 * sans entreprise renseignée était rattaché d'office au client de la session, donc nommé à tort.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type React from "react";

const m = vi.hoisted(() => ({ session: vi.fn(), generer: vi.fn() }));

vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", () => ({
  assertDossierOuvert: async () => ({ ok: true, sessionId: null }),
  assertDossierOuvertSiRegeneration: async () => ({ ok: true, sessionId: null }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: { findUnique: (...a: unknown[]) => m.session(...a) },
    dossierFinancement: { findFirst: async () => ({ financeurNom: "OPCO test" }) },
    client: {
      findUnique: async () => ({
        raisonSociale: "Entreprise A",
        siret: null,
        adresse: null,
        contactNom: null,
        contactEmail: null,
        contactFonction: null,
        opco: null,
        opcoIdentifie: null,
      }),
    },
    documentSignatureToken: { findFirst: async () => null },
    documentGenere: { findFirst: async () => null },
  },
}));
// « editor » ne peut pas émettre de lien : l'action s'arrête après la génération.
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(async () => ({ userId: "u", role: "editor" })),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => m.generer(...a),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({}),
}));

import { genererMandatOpcoAction } from "@/server/actions/qualiopi/documents";

const SESSION = "11111111-1111-4111-8111-111111111111";
const A = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";

const inscrit = (nom: string, clientId: string | null) => ({
  statut: "planifiee",
  clientId,
  financementType: null,
  trainee: { nom, prenom: "Alex" },
});

function session(interEntreprises: boolean, enrollments: unknown[]) {
  return {
    id: SESSION,
    clientId: A,
    interEntreprises,
    financementType: "opco",
    titreSession: "Formation test",
    dateDebut: new Date("2027-01-11T08:00:00Z"),
    dateFin: new Date("2027-01-11T16:00:00Z"),
    formationSnapshot: null,
    formation: { dureeHeures: 7 },
    enrollments,
  };
}

let stagiaires: string[] | null = null;
beforeEach(() => {
  vi.clearAllMocks();
  stagiaires = null;
  m.generer.mockImplementation(
    async (i: { buildElement: (n: string) => React.ReactElement<never> }) => {
      const props = i.buildElement("N-1").props as {
        data: { action: { stagiaires: string[] } };
      };
      stagiaires = props.data.action.stagiaires;
      return { id: "doc-1", numero: "N-1" };
    },
  );
});

const generer = () => genererMandatOpcoAction({ sessionId: SESSION, clientId: A });

describe("genererMandatOpcoAction — salariés du mandant", () => {
  it("🔴 INTER : un inscrit sans entreprise fait refuser, au lieu d'être attribué au client", async () => {
    m.session.mockResolvedValue(session(true, [inscrit("Dupont", A), inscrit("Petit", null)]));
    const r = await generer();
    expect("error" in r && r.error).toContain("Indiquez l'entreprise de : Alex Petit");
    expect(m.generer).not.toHaveBeenCalled();
  });

  it("INTER : seuls les salariés du mandant sont listés", async () => {
    m.session.mockResolvedValue(session(true, [inscrit("Dupont", A), inscrit("Durand", B)]));
    expect("data" in (await generer())).toBe(true);
    expect(stagiaires).toEqual(["Alex Dupont"]);
  });

  it("INTRA : un inscrit sans client relève toujours du client de la session", async () => {
    m.session.mockResolvedValue(session(false, [inscrit("Dupont", null), inscrit("Petit", null)]));
    expect("data" in (await generer())).toBe(true);
    expect(stagiaires).toEqual(["Alex Dupont", "Alex Petit"]);
  });
});
