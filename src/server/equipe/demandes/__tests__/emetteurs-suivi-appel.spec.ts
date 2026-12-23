/**
 * @vitest-environment node
 * Les trois e-mails de suivi des demandes d'appel (A2, A10a, A10b) : éteints, rien ne part ; allumés, un envoi,
 * jamais de doublon au second passage, que l'e-mail parte ou soit garé en corbeille de validation.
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
  /** Mode validation : l'e-mail est garé en corbeille, sans contrôle du `jobId` (comme `enqueueEmail`). */
  validation: false,
  corbeilleMuette: false,
  journalMuet: false,
  /** Fiche de l'apporteur retirée du réseau : `envoyer` refuse. */
  ficheRetiree: false,
  garees: [] as string[],
  /** Demandes lues une par une (offres réellement examinées). */
  lues: 0,
  offres: [] as { id: string; apporteurId: string }[],
  envois: [] as { gabarit: string; jobId: string; payload: Record<string, unknown> }[],
  vus: new Set<string>(),
  ligne: {} as Record<string, unknown>,
  appel: {} as Record<string, unknown>,
  /** Applique ce que la requête demande : apporteurs voulus, page suivante, taille. */
  lireOffres: async (a: {
    where: { apporteurId: { in: string[] }; id?: { gt: string } };
    take: number;
  }): Promise<{ id: string }[]> =>
    h.offres
      .filter((o) => a.where.apporteurId.in.includes(o.apporteurId))
      .filter((o) => !a.where.id || o.id > a.where.id.gt)
      .sort((x, y) => (x.id < y.id ? -1 : 1))
      .slice(0, a.take),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { emailsDemandeAppel: "equipe.e_mails_demande_appel" },
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.e_mails_demande_appel" && h.allume,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findUnique: async () => {
        h.lues += 1;
        return h.ligne;
      },
      findMany: h.lireOffres,
    },
    emailOutbox: {
      findFirst: async (a: { where: { jobId: string } }) => {
        if (h.corbeilleMuette) throw new Error("base muette");
        return h.garees.includes(a.where.jobId) ? { id: "o1" } : null;
      },
    },
    teamMemberDemandeAppel: { findUnique: async () => h.appel },
    submission: { findUnique: async () => ({ companyName: "Entreprise Test" }) },
    apporteurReseau: { findUnique: async () => ({ email: "a@example.test" }) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({
  rappelGardeActif: async () => h.rappelChoisi,
  apporteursAvecRappel: async () => (h.rappelChoisi ? [APPORTEUR] : []),
}));
vi.mock("@/features/apporteurs-reseau/commissions", () => ({
  dejaEnvoye: async (jobId: string) => {
    if (h.journalMuet) throw new Error("base muette");
    return h.vus.has(jobId);
  },
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  // Même contrat que la file : un `jobId` déjà vu n'est pas remis en file.
  envoyer: async (e: { gabarit: string; jobId: string; payload: Record<string, unknown> }) => {
    if (h.ficheRetiree) return "fiche-retiree";
    if (h.validation) {
      h.garees.push(e.jobId);
      return "en-validation";
    }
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
  h.validation = false;
  h.corbeilleMuette = false;
  h.journalMuet = false;
  h.ficheRetiree = false;
  h.garees.length = 0;
  h.lues = 0;
  h.offres = [{ id: DEMANDE, apporteurId: APPORTEUR }];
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
    auteur: "apporteur",
    declareAt: new Date("2026-12-21T09:00:00Z"),
    controle: "coherent",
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
    expect(await passerRappelsOffreAppel(T0)).toEqual({ mis: 0, echecs: [] });
    expect(await emettreRappelOffre(DEMANDE, T0)).toBe("deja");
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]).toMatchObject({
      gabarit: "demande-appel-rappel-offre",
      jobId: `demande-appel-rappel-offre-${DEMANDE}`,
    });
    expect(h.envois[0]!.payload).toMatchObject({ v: 1, demandeId: DEMANDE });
  });

  it("A2 : en mode validation, deux passages = une seule ligne garée", async () => {
    h.validation = true;
    expect((await passerRappelsOffreAppel(T0)).mis).toBe(1);
    expect((await passerRappelsOffreAppel(T0)).mis).toBe(0);
    expect(h.garees).toEqual([`demande-appel-rappel-offre-${DEMANDE}`]);
  });

  it("A2 : corbeille ou journal muet = on ne sait pas, rien ne part", async () => {
    h.corbeilleMuette = true;
    expect(await emettreRappelOffre(DEMANDE, T0)).toBe("indisponible");
    h.corbeilleMuette = false;
    h.journalMuet = true;
    const r = await passerRappelsOffreAppel(T0);
    expect(r.mis).toBe(0);
    expect(r.echecs).toHaveLength(1);
    expect(h.envois).toEqual([]);
  });

  it("A2 : plus de 50 offres sans rappel coché n'empêchent pas celle qui l'a", async () => {
    h.offres = Array.from({ length: 60 }, (_, i) => ({ id: UUID(100 + i), apporteurId: UUID(5) }));
    h.offres.push({ id: UUID(900), apporteurId: APPORTEUR });
    expect((await passerRappelsOffreAppel(T0)).mis).toBe(1);
    expect(h.lues).toBe(1); // les 60 autres ne sont pas examinées
  });

  it("A2 : plus de 50 offres avec rappel coché sont toutes examinées", async () => {
    h.offres = Array.from({ length: 120 }, (_, i) => ({
      id: UUID(100 + i),
      apporteurId: APPORTEUR,
    }));
    await passerRappelsOffreAppel(T0);
    expect(h.lues).toBe(120);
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
    expect(await emettreQuestionDeclaration(APPEL, q)).toBe("ignore");
    h.appel = { ...h.appel, controle: "non_retenue" };
    expect(await emettreQuestionDeclaration(APPEL, q)).toBe("ignore");
    expect(await emettreQuestionDeclaration(APPEL, "")).toBe("ignore");
  });

  it("A10a : part pendant un examen ouvert (« doute » n'est pas une décision)", async () => {
    h.appel = { ...h.appel, controle: "doute", controleAt: T0 };
    expect(await emettreQuestionDeclaration(APPEL, "Quelle heure ?")).toBe("mis-en-file");
  });

  it("A10a, A10b : appel saisi par l'équipe → rien, l'apporteur n'a rien noté", async () => {
    h.appel = { ...h.appel, auteur: "societe" };
    expect(await emettreQuestionDeclaration(APPEL, "Quelle heure ?")).toBe("ignore");
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("ignore");
    expect(h.envois).toEqual([]);
  });

  it("A10a, A10b : ligne sans apporteur → rien, jamais l'apporteur de la demande à sa place", async () => {
    h.appel = { ...h.appel, apporteurId: null };
    expect(await emettreQuestionDeclaration(APPEL, "Quelle heure ?")).toBe("ignore");
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("ignore");
    expect(h.envois).toEqual([]);
  });

  it("A10b : une décision par ligne, sans doublon", async () => {
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("mis-en-file");
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("mis-en-file");
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.payload).toMatchObject({ decision: "Maintenu.", motif: "Cohérent." });
    expect(await emettreDecisionDeclaration(APPEL, "", "x")).toBe("ignore");
  });

  it("A10b : apporteur retiré du réseau → retenu, pas une panne à rejouer", async () => {
    h.ficheRetiree = true;
    expect(await emettreDecisionDeclaration(APPEL, "Maintenu.", "Cohérent.")).toBe("retenu");
  });
});
