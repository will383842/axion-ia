/**
 * E4 — le bloc « E-mails envoyés » de la fiche candidature, rendu RÉEL de la
 * page : ce qu'on vérifie ici n'est pas la lecture (son spec est à côté), c'est
 * le BRANCHEMENT.
 *
 *   · un administrateur voit le bloc, avec les lignes de SA candidature ;
 *   · un compte de consultation (`reader`) ne le voit pas — et le journal n'est
 *     même pas interrogé : la garde est posée avant la lecture, pas après ;
 *   · un journal illisible écrit « illisible » sans faire tomber la fiche.
 *
 * Aucune adresse réelle : domaine `.invalid` / `.test` (RFC 2606).
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

const etat = vi.hoisted(() => ({
  role: "admin" as string | null,
  logs: [] as any[],
  journalEnPanne: false,
  appelsJournal: 0,
}));

const detail = vi.fn();
const candidatureLue = vi.fn(async (): Promise<unknown> => null);
const videosMock = vi.fn(async () => []);

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: etat.role } }) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/admin-inbox/reads", () => ({ markInboxRead: async () => undefined }));
vi.mock("@/features/admin-job-applications/actions", () => ({
  getApplicationDetailAction: (...a: unknown[]) => detail(...a),
  updateApplicationStatusAction: vi.fn(),
  deleteApplicationAction: vi.fn(),
}));
vi.mock("@/features/admin-job-offers/actions", () => ({
  getJobOfferDetailAction: async () => null,
}));
vi.mock("@/features/admin-job-applications/timeline", () => ({
  lireFrise: async () => [],
  lireEntretiens: async () => [],
  LIBELLE_EVENEMENT: {},
  LIBELLE_LIVRAISON: {},
}));
vi.mock("@/features/admin-job-applications/accuse-reception", () => ({
  lireAccuseReception: async () => null,
}));
vi.mock("@/features/admin-job-applications/proposer-reseau", () => ({
  ficheApporteurDeLaCandidature: async () => null,
  proposerReseauApporteursAction: vi.fn(),
}));
vi.mock("@/features/admin-job-applications/reply-actions", () => ({
  repondreAuCandidatAction: vi.fn(),
  rejouerReponseEchoueeAction: vi.fn(),
  etatLivraisonReponseAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/formateurs-independants/etats-entree", () => ({
  invitationAutoFormateursAllumee: async () => false,
  lireEtatsEntree: async () => ({ modeles_composeur: false }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/suivi-invitations", () => ({
  resumeInvitationDeLaFiche: async () => null,
}));
vi.mock("@/server/careers/videos-candidat", () => ({ relancerAnalysesEnAttente: async () => 0 }));
vi.mock("@/server/auth/habilitations", async (importOriginal) => ({
  // La règle d'accès à la fiche reste la vraie.
  ...(await importOriginal<typeof import("@/server/auth/habilitations")>()),
  peutEngager: () => false,
}));
vi.mock("@/env", () => ({
  env: { CALENDRIER_APPORTEUR_URL: undefined, CALENDLY_APPORTEUR_URL: undefined },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobApplicationLink: { findMany: async () => [] },
    jobApplicationVideo: { findMany: () => videosMock() },
    trainer: { findUnique: async () => null },
    jobApplication: { findUnique: () => candidatureLue() },
    emailLog: {
      findMany: async () => {
        etat.appelsJournal += 1;
        if (etat.journalEnPanne) throw new Error("journal indisponible");
        return etat.logs;
      },
    },
  },
}));
vi.mock("../ReponsesRecuesCandidat", () => ({ ReponsesRecuesCandidat: () => null }));

import Page from "../page";

const CANDIDATE = "camille@exemple.invalid";

function candidature(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    civility: null,
    firstName: "Amina",
    lastName: "Test",
    email: CANDIDATE,
    phone: "0600000000",
    city: null,
    currentRole: null,
    experienceBand: null,
    availability: null,
    salaryExpectation: null,
    linkedinUrl: null,
    hasDriverLicense: null,
    hasVehicle: null,
    hasCv: false,
    cvOriginalName: null,
    hasPhoto: false,
    photoMimeType: null,
    photoOriginalName: null,
    motivation: null,
    answers: {},
    offerId: null,
    offerTitleSnap: "Monteur vidéo",
    submittedAt: new Date("2026-10-01T10:00:00Z"),
    status: "reviewing",
    rejectionReason: null,
    internalNotes: null,
    assignedTo: null,
    needsAttention: false,
    trainerId: null,
    ...over,
  };
}

const ligne = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "22222222-2222-4222-8222-222222222222",
  template: "candidature-accuse-reception",
  recipient: CANDIDATE,
  status: "sent",
  bounceType: null,
  createdAt: new Date("2026-10-01T10:05:00Z"),
  sentAt: null,
  dueAt: null,
  error: null,
  entityType: "JobApplication",
  entityId: "11111111-1111-1111-1111-111111111111",
  contenu: { subject: "Votre candidature est bien reçue", attachmentNames: ["cv.pdf"] },
  ...extra,
});

async function rendre(): Promise<HTMLElement> {
  detail.mockResolvedValue(candidature());
  const el = await Page({ params: Promise.resolve({ adminPrefix: "pilotage", id: "x" }) });
  return render(el).container;
}

beforeEach(() => {
  cleanup();
  etat.role = "admin";
  etat.logs = [];
  etat.journalEnPanne = false;
  etat.appelsJournal = 0;
  detail.mockReset();
  candidatureLue.mockReset().mockResolvedValue(null);
});

describe("fiche candidature — bloc « E-mails envoyés »", () => {
  it("un administrateur voit les e-mails partis vers cette candidature", async () => {
    etat.logs = [ligne()];
    await rendre();
    expect(screen.getByRole("heading", { name: /e-mails envoyés \(1\)/i })).toBeTruthy();
    expect(screen.getByText("Votre candidature est bien reçue")).toBeTruthy();
    expect(screen.getByText(`E-mails adressés à : ${CANDIDATE}`)).toBeTruthy();
    expect(screen.getByText("cv.pdf")).toBeTruthy();
    // La ligne rattachée à la candidature s'ouvre sur la copie exacte du journal.
    expect(screen.getByRole("link", { name: /voir la copie exacte/i }).getAttribute("href")).toBe(
      "/fr/pilotage/emails-envoyes/22222222-2222-4222-8222-222222222222",
    );
    // Et son rattachement se lit en français, jamais « JobApplication ».
    expect(screen.getByText("Candidature à une offre")).toBeTruthy();
    expect(screen.queryByText("JobApplication")).toBeNull();
  });

  it("un compte de consultation ne voit pas le bloc — et le journal n'est pas lu", async () => {
    etat.role = "reader";
    etat.logs = [ligne()];
    const c = await rendre();
    expect(screen.queryByRole("heading", { name: /e-mails envoyés/i })).toBeNull();
    expect(c.textContent).not.toContain("Votre candidature est bien reçue");
    expect(etat.appelsJournal).toBe(0);
  });

  it("sans e-mail envoyé : le bloc le dit, il ne disparaît pas", async () => {
    await rendre();
    expect(screen.getByRole("heading", { name: /e-mails envoyés \(0\)/i })).toBeTruthy();
    expect(screen.getByText(/Aucun e-mail envoyé à cette personne/i)).toBeTruthy();
  });

  it("journal illisible : « illisible » à l'écran, la fiche reste entière", async () => {
    etat.journalEnPanne = true;
    const c = await rendre();
    expect(screen.getByText(/journal des e-mails est illisible/i)).toBeTruthy();
    // La fiche n'est pas tombée pour autant : son en-tête et son suivi sont là.
    expect(screen.getByRole("heading", { name: /Amina Test/ })).toBeTruthy();
    expect(c.querySelector("#status")).not.toBeNull();
  });
});
