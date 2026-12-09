/**
 * @vitest-environment node
 *
 * [B4] Deux rappels (J+5, J+12) après l'invitation à créer sa page, puis plus rien.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  actif: vi.fn(),
  lignes: vi.fn(),
  journaux: vi.fn(),
  creer: vi.fn(),
  apporteur: vi.fn(),
  membre: vi.fn(),
  brouillon: vi.fn(),
  retrait: vi.fn(),
  preavis: vi.fn(),
  refus: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: m.apporteur },
    teamPageInvitation: { findMany: m.lignes, create: m.creer },
    emailLog: { findMany: m.journaux },
    teamMember: { findUnique: m.membre, findFirst: vi.fn().mockResolvedValue(null) },
    teamPageBrouillon: { findUnique: m.brouillon },
    siteSetting: { findUnique: vi.fn().mockResolvedValue(null) },
    apporteurReseauRetrait: {
      findUnique: async () => ((await m.retrait()) ? { remisLe: null } : null),
    },
    apporteurResiliation: {
      findUnique: async () => ((await m.preavis()) ? { executeeAt: null } : null),
    },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationAuto: "equipe.invitation_auto", rappels: "equipe.rappels" },
  lireInterrupteursEquipe: vi.fn(),
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (typeof v === "string" ? v.replace(/^enc:/, "") : v),
  isDecryptedEmailUsable: (v: string | null | undefined) => Boolean(v && v.includes("@")),
}));
vi.mock("../retrait", () => ({
  GABARITS_ARGENT: new Set<string>(),
  argentEnJeu: vi.fn(),
  retraitDe: m.retrait,
}));
vi.mock("../resiliation", () => ({ lireResiliationEnCours: m.preavis }));
vi.mock("../page-equipe-refus", () => ({ refusActif: m.refus }));
vi.mock("../modeles-emails", () => ({
  appliquerModele: async (e: { payload: unknown }) => e.payload,
}));
vi.mock("../jeton", () => ({ urlDossier: () => "https://exemple.invalid/lien" }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/server/email/envoi-monde", async (orig) => ({
  ...(await orig<typeof import("@/server/email/envoi-monde")>()),
  retirerEnvoiEchoue: vi.fn(),
}));

import { passerRappelsInvitation } from "../page-equipe-invitation";

const JOUR = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-01T09:00:00Z"); // invitation (rang 0) enfilée
const apresJours = (j: number) => new Date(T0.getTime() + j * JOUR);
const id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const JOB0 = `apporteur-page-invitation-${id(1)}-r0-contresignature`;

const ligne = (rang: number, source = "auto") => ({
  apporteurId: id(1),
  rang,
  source,
  jobId: rang === 0 ? JOB0 : `apporteur-page-invitation-${id(1)}-r${rang}-x`,
  enfileeAt: T0,
});

/** Lignes déjà écrites pour la personne 1 ; le journal d'e-mail dit si le rang 0 est parti. */
function poser(rangs: number[], etatJournal: "sent" | "failed" = "sent") {
  m.lignes.mockResolvedValue(rangs.map((r) => ligne(r)));
  m.journaux.mockImplementation(async ({ where }: { where: { jobId: { in: string[] } } }) =>
    etatJournal === "sent" && where.jobId.in.includes(JOB0) ? [{ jobId: JOB0 }] : [],
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  m.actif.mockResolvedValue(true);
  poser([0]);
  m.creer.mockResolvedValue({});
  m.apporteur.mockImplementation(async ({ select }: { select: Record<string, boolean> }) =>
    "email" in select
      ? { email: "enc:claire@exemple.invalid", prenom: "enc:Claire" }
      : { statut: "signe", resilieAt: null, effaceLe: null },
  );
  m.membre.mockResolvedValue(null);
  m.brouillon.mockResolvedValue(null);
  m.retrait.mockResolvedValue(null);
  m.preavis.mockResolvedValue(null);
  m.refus.mockResolvedValue(null);
  m.enqueue.mockResolvedValue({ enqueued: true });
});

describe("passerRappelsInvitation", () => {
  it("J+4 : rien", async () => {
    const r = await passerRappelsInvitation(apresJours(4));
    expect(r.envoyes).toBe(0);
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("J+5 : rappel 1, avec le jobId de B3a2 et la ligne de rang 1", async () => {
    const r = await passerRappelsInvitation(apresJours(5));
    expect(r.envoyes).toBe(1);
    expect(m.enqueue).toHaveBeenCalledTimes(1);
    expect(m.enqueue.mock.calls[0]![4].jobId).toBe(
      `apporteur-page-invitation-${id(1)}-r1-20261206`,
    );
    expect(m.creer.mock.calls[0]![0].data).toMatchObject({
      apporteurId: id(1),
      rang: 1,
      variante: "invitation",
      source: "auto",
      jobId: `apporteur-page-invitation-${id(1)}-r1-20261206`,
      resultat: "envoye",
      parId: "systeme",
    });
  });

  it("l'état d'envoi du rang 0 se lit dans le journal d'e-mail, par le job_id de sa ligne", async () => {
    await passerRappelsInvitation(apresJours(5));
    expect(m.journaux.mock.calls[0]![0].where).toMatchObject({
      jobId: { in: [JOB0] },
      status: "sent",
    });
  });

  it("J+11 avec le rappel 1 déjà parti : rien", async () => {
    poser([0, 1]);
    expect((await passerRappelsInvitation(apresJours(11))).envoyes).toBe(0);
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("J+12 avec le rappel 1 déjà parti : rappel 2", async () => {
    poser([0, 1]);
    const r = await passerRappelsInvitation(apresJours(12));
    expect(r.envoyes).toBe(1);
    expect(m.enqueue.mock.calls[0]![4].jobId).toBe(
      `apporteur-page-invitation-${id(1)}-r2-20261213`,
    );
    expect(m.creer.mock.calls[0]![0].data.rang).toBe(2);
  });

  it("J+30 : les rangs 0, 1 et 2 existent, plus rien jamais (pas de troisième rappel)", async () => {
    poser([0, 1, 2]);
    expect((await passerRappelsInvitation(apresJours(30))).envoyes).toBe(0);
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("jamais deux rappels dans le même passage, même en retard (J+12 sans rang 1 : rappel 1 seulement)", async () => {
    const r = await passerRappelsInvitation(apresJours(12));
    expect(r.envoyes).toBe(1);
    expect(m.enqueue.mock.calls[0]![4].jobId).toContain("-r1-");
  });

  it("invitation en échec (journal pas « sent ») : aucun rappel", async () => {
    poser([0], "failed");
    expect((await passerRappelsInvitation(apresJours(6))).envoyes).toBe(0);
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("brouillon commencé à J+3 : rien à J+5, aucune ligne écrite", async () => {
    m.brouillon.mockResolvedValue({ id: "b" });
    const r = await passerRappelsInvitation(apresJours(5));
    expect(r).toMatchObject({ envoyes: 0, ecartees: { brouillon: 1 } });
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it.each([
    ["préavis", () => m.preavis.mockResolvedValue({ notifieeLe: "x" }), "preavis"],
    ["refus", () => m.refus.mockResolvedValue({ depuis: new Date() }), "refus"],
    [
      "page demandée",
      () => m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: null }),
      "page_demandee",
    ],
  ])("%s : rien", async (_n, poserCas, motif) => {
    poserCas();
    const r = await passerRappelsInvitation(apresJours(5));
    expect(r).toMatchObject({ envoyes: 0, ecartees: { [motif]: 1 } });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("interrupteur éteint : rien n'est lu, rien n'est envoyé", async () => {
    m.actif.mockResolvedValue(false);
    expect(await passerRappelsInvitation(apresJours(6))).toEqual({ envoyes: 0, ecartees: {} });
    expect(m.lignes).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("une invitation manuelle (source « console ») ouvre les mêmes rappels", async () => {
    m.lignes.mockResolvedValue([ligne(0, "console")]);
    m.journaux.mockResolvedValue([{ jobId: JOB0 }]);
    expect((await passerRappelsInvitation(apresJours(5))).envoyes).toBe(1);
  });

  it("seules les invitations (pas la demande de nouvel accord) ouvrent des rappels", async () => {
    await passerRappelsInvitation(apresJours(5));
    expect(m.lignes.mock.calls[0]![0].where).toMatchObject({ variante: "invitation" });
  });

  it("une invitation de V1a, sans ligne : aucun rappel", async () => {
    m.lignes.mockResolvedValue([]);
    expect((await passerRappelsInvitation(apresJours(30))).envoyes).toBe(0);
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("table absente (M1b pas en ligne) : rien, sans erreur", async () => {
    m.lignes.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await passerRappelsInvitation(apresJours(6))).toEqual({ envoyes: 0, ecartees: {} });
  });
});
