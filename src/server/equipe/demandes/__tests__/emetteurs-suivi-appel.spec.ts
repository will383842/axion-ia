/**
 * @vitest-environment node
 * Les trois e-mails de suivi des demandes d'appel (A2, A10a, A10b) : éteints, rien ne part ; allumés, un envoi,
 * jamais de doublon au second passage (clé d'envoi stable).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const DEMANDE = UUID(1);
const APPORTEUR = UUID(2);
const APPEL = UUID(3);
const SOUMISSION = UUID(4);

const h = vi.hoisted(() => ({
  allume: false,
  rappelChoisi: true,
  envois: [] as { gabarit: string; jobId: string; payload: Record<string, unknown> }[],
  vus: new Set<string>(),
  ligne: {} as Record<string, unknown>,
  appel: {} as Record<string, unknown>,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { emailsDemandeAppel: "equipe.e_mails_demande_appel" },
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.e_mails_demande_appel" && h.allume,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findUnique: async () => h.ligne, findMany: async () => [{ id: DEMANDE }] },
    teamMemberDemandeAppel: { findUnique: async () => h.appel },
    submission: { findUnique: async () => ({ companyName: "Entreprise Test" }) },
    apporteurReseau: { findUnique: async () => ({ email: "a@example.test" }) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({
  rappelGardeActif: async () => h.rappelChoisi,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  // Même contrat que la file : un `jobId` déjà vu n'est pas remis en file.
  envoyer: async (e: { gabarit: string; jobId: string; payload: Record<string, unknown> }) => {
    if (h.vus.has(e.jobId)) return "envoye";
    h.vus.add(e.jobId);
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("../reception-en-service", () => ({ emissionAppelPermise: async () => true }));

import {
  emettreDecisionDeclaration,
  emettreQuestionDeclaration,
  emettreRappelOffre,
} from "../emetteurs-appel";
import { passerRappelsOffreAppel } from "../rappel-offre-appel";

const T0 = new Date("2026-12-22T10:00:00Z");

beforeEach(() => {
  h.allume = false;
  h.rappelChoisi = true;
  h.envois.length = 0;
  h.vus.clear();
  h.ligne = {
    id: DEMANDE,
    submissionId: SOUMISSION,
    apporteurId: APPORTEUR,
    regime: "appel_v4",
    appelEtat: null,
    appelJusquAt: null,
    appelPrisAt: null,
    gardeJusquAt: new Date(T0.getTime() + 30 * 60_000),
    repriseAt: null,
    affectation: null,
    c2DemandeAt: null,
    c2EnvoyeAt: null,
    rappelSouhaite: false,
  };
  h.appel = {
    id: APPEL,
    demandeId: DEMANDE,
    apporteurId: APPORTEUR,
    declareAt: new Date("2026-12-21T09:00:00Z"),
    controleAt: null,
  };
});

describe("interrupteur éteint : rien ne part", () => {
  it("A2, A10a, A10b", async () => {
    expect(await emettreRappelOffre(DEMANDE, T0)).toBe("ignore");
    expect(await emettreQuestionDeclaration(APPEL, "Pouvez-vous préciser l'heure ?")).toBe(
      "ignore",
    );
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("ignore");
    expect((await passerRappelsOffreAppel(T0)).mis).toBe(0);
    expect(h.envois).toEqual([]);
  });
});

describe("interrupteur allumé : un envoi, pas de doublon", () => {
  beforeEach(() => {
    h.allume = true;
  });

  it("A2 : rappel une fois, même au second passage", async () => {
    expect((await passerRappelsOffreAppel(T0)).mis).toBe(1);
    expect((await passerRappelsOffreAppel(T0)).mis).toBe(1); // la file écarte le doublon
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]).toMatchObject({
      gabarit: "demande-appel-rappel-offre",
      jobId: `demande-appel-rappel-offre-${DEMANDE}`,
    });
    expect(h.envois[0]!.payload).toMatchObject({ v: 1, demandeId: DEMANDE });
  });

  it("A2 : rien si l'apporteur n'a pas demandé le rappel, si l'offre est prise ou trop loin", async () => {
    h.rappelChoisi = false;
    expect(await emettreRappelOffre(DEMANDE, T0)).toBe("ignore");
    h.rappelChoisi = true;
    h.ligne = { ...h.ligne, appelPrisAt: T0 };
    expect(await emettreRappelOffre(DEMANDE, T0)).toBe("ignore");
    h.ligne = {
      ...h.ligne,
      appelPrisAt: null,
      gardeJusquAt: new Date(T0.getTime() + 5 * 3_600_000),
    };
    expect(await emettreRappelOffre(DEMANDE, T0)).toBe("ignore");
    expect(h.envois).toEqual([]);
  });

  it("A10a : une question par ligne, refusée si la ligne est déjà tranchée", async () => {
    const q = "Pouvez-vous préciser l'heure de l'appel ?";
    expect(await emettreQuestionDeclaration(APPEL, q)).toBe("mis-en-file");
    expect(await emettreQuestionDeclaration(APPEL, q)).toBe("mis-en-file");
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.payload).toMatchObject({ v: 1, appelId: APPEL, question: q });
    h.appel = { ...h.appel, controleAt: T0 };
    expect(await emettreQuestionDeclaration(UUID(9), q)).toBe("ignore");
    expect(await emettreQuestionDeclaration(APPEL, "")).toBe("ignore");
  });

  it("A10b : une décision par ligne, sans doublon", async () => {
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("mis-en-file");
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("mis-en-file");
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.payload).toMatchObject({ decision: "Maintenu.", motif: "Cohérent." });
    expect(await emettreDecisionDeclaration(APPEL, "", "x")).toBe("ignore");
  });
});
