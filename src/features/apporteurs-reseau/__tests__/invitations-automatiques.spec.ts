/**
 * @vitest-environment node
 *
 * [B3b] Invitation automatique, deux jours après la contresignature (étape du passage quotidien).
 * Dépend de M1b (table `team_page_invitations`) et de B3a2 (`envoyerInvitationPage`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  etat: vi.fn(),
  candidats: vi.fn(),
  lignes: vi.fn(),
  creer: vi.fn(),
  apporteur: vi.fn(),
  membre: vi.fn(),
  brouillon: vi.fn(),
  reglage: vi.fn(),
  membreExemple: vi.fn(),
  retrait: vi.fn(),
  preavis: vi.fn(),
  refus: vi.fn(),
  enqueue: vi.fn(),
  ligne0: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: m.candidats, findUnique: m.apporteur },
    teamPageInvitation: { findMany: m.lignes, findFirst: m.ligne0, create: m.creer },
    teamMember: { findUnique: m.membre, findFirst: m.membreExemple },
    teamPageBrouillon: { findUnique: m.brouillon },
    siteSetting: { findUnique: m.reglage },
    // L'éligibilité (page-equipe-eligibilite) lit retrait et préavis directement.
    apporteurReseauRetrait: {
      findUnique: async () => ((await m.retrait()) ? { remisLe: null } : null),
    },
    apporteurResiliation: {
      findUnique: async () => ((await m.preavis()) ? { executeeAt: null } : null),
    },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationAuto: "equipe.invitation_auto" },
  lireInterrupteursEquipe: m.etat,
  interrupteurEquipeActif: async () => (await m.etat())["equipe.invitation_auto"].actif,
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

import {
  DELAI_INVITATION_APRES_CONTRESIGNATURE_MS,
  invitationAutoActive,
  passerInvitationsAutomatiques,
  programmerInvitationPageApresContresignature,
} from "../page-equipe-invitation";

const CLE = "equipe.invitation_auto";
const DEPUIS = new Date("2026-12-01T00:00:00Z");
// 7 décembre 2026, 09 h UTC
const MAINTENANT = new Date("2026-12-07T09:00:00Z");
const MIN = 60_000;
// Contresignée une minute avant « maintenant », après l'allumage.
const SIGNE = new Date(MAINTENANT.getTime() - MIN);

const allume = (depuis: Date | null = DEPUIS) => ({
  [CLE]: { actif: depuis !== null, depuis, modifieLe: null, modifiePar: null },
});
const id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const candidat = (i: number) => ({ id: id(i) });

beforeEach(() => {
  vi.resetAllMocks();
  m.etat.mockResolvedValue(allume());
  m.candidats.mockResolvedValue([candidat(1)]);
  m.lignes.mockResolvedValue([]);
  m.ligne0.mockResolvedValue(null);
  m.creer.mockResolvedValue({});
  m.apporteur.mockImplementation(async ({ select }: { select: Record<string, boolean> }) =>
    "email" in select
      ? { email: "enc:claire@exemple.invalid", prenom: "enc:Claire" }
      : "signeParSocieteAt" in select
        ? { signeParSocieteAt: SIGNE }
        : { statut: "signe", resilieAt: null, effaceLe: null },
  );
  m.membre.mockResolvedValue(null);
  m.membreExemple.mockResolvedValue(null);
  m.brouillon.mockResolvedValue(null);
  m.reglage.mockResolvedValue(null);
  m.retrait.mockResolvedValue(null);
  m.preavis.mockResolvedValue(null);
  m.refus.mockResolvedValue(null);
  m.enqueue.mockResolvedValue({ enqueued: true });
});

describe("passerInvitationsAutomatiques", () => {
  it("(a) interrupteur éteint ou sans date valide : rien n'est lu, rien n'est envoyé", async () => {
    m.etat.mockResolvedValue(allume(null));
    expect(await passerInvitationsAutomatiques(MAINTENANT)).toEqual({ envoyees: 0, ecartees: {} });
    expect(m.candidats).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(await invitationAutoActive()).toBe(false);
  });

  it("(b) la borne basse est la date d'allumage : aucune invitation rétroactive", async () => {
    await passerInvitationsAutomatiques(MAINTENANT);
    const where = m.candidats.mock.calls[0]![0].where;
    expect(where.statut).toBe("signe");
    expect(where.resilieAt).toBeNull();
    expect(where.signeParSocieteAt.gte).toEqual(DEPUIS);
    expect(m.candidats.mock.calls[0]![0].orderBy).toEqual({ signeParSocieteAt: "asc" });
  });

  it("(c) la borne haute est « maintenant moins 15 min » (filet de rattrapage)", async () => {
    await passerInvitationsAutomatiques(MAINTENANT);
    const lte = m.candidats.mock.calls[0]![0].where.signeParSocieteAt.lte as Date;
    expect(lte.getTime()).toBe(MAINTENANT.getTime() - 15 * MIN);
    // Trop récent : la base ne rend aucun candidat (la borne l'exclut)
    vi.clearAllMocks();
    m.etat.mockResolvedValue(allume());
    m.candidats.mockResolvedValue([]);
    expect(await passerInvitationsAutomatiques(MAINTENANT)).toEqual({ envoyees: 0, ecartees: {} });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("(c) filet : un envoi, le jobId du rang 0 (sans date), et la ligne de rang 0", async () => {
    const r = await passerInvitationsAutomatiques(MAINTENANT);
    expect(r).toEqual({ envoyees: 1, ecartees: {} });
    expect(m.enqueue).toHaveBeenCalledTimes(1);
    const opts = m.enqueue.mock.calls[0]![4];
    expect(opts.jobId).toBe(`apporteur-page-invitation-${id(1)}-r0-contresignature`);
    expect(m.creer).toHaveBeenCalledTimes(1);
    expect(m.creer.mock.calls[0]![0].data).toMatchObject({
      apporteurId: id(1),
      rang: 0,
      variante: "invitation",
      source: "auto",
      jobId: `apporteur-page-invitation-${id(1)}-r0-contresignature`,
      resultat: "envoye",
      parId: "systeme",
    });
  });

  it.each([
    ["préavis", () => m.preavis.mockResolvedValue({ notifieeLe: "x" }), "preavis"],
    ["refus", () => m.refus.mockResolvedValue({ depuis: new Date() }), "refus"],
    [
      "page demandée",
      () => m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: null }),
      "page_demandee",
    ],
    ["brouillon", () => m.brouillon.mockResolvedValue({ id: "b" }), "brouillon"],
  ])("(d) %s : rien n'est envoyé, aucune ligne écrite", async (_n, poser, motif) => {
    poser();
    const r = await passerInvitationsAutomatiques(MAINTENANT);
    expect(r).toEqual({ envoyees: 0, ecartees: { [motif]: 1 } });
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("(e) second passage : une ligne de rang 0 existe, rien n'est renvoyé", async () => {
    m.lignes.mockResolvedValue([{ apporteurId: id(1) }]);
    expect(await passerInvitationsAutomatiques(MAINTENANT)).toEqual({ envoyees: 0, ecartees: {} });
    expect(m.lignes.mock.calls[0]![0].where).toMatchObject({ rang: 0 });
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("(f) 15 candidats : dix envois au plus, délais croissants de 6 minutes", async () => {
    m.candidats.mockResolvedValue(Array.from({ length: 15 }, (_, i) => candidat(i + 1)));
    const r = await passerInvitationsAutomatiques(MAINTENANT);
    expect(r.envoyees).toBe(10);
    expect(m.enqueue).toHaveBeenCalledTimes(10);
    const delais = m.enqueue.mock.calls.map((c) => c[4].delayMs ?? 0);
    expect(delais).toEqual(Array.from({ length: 10 }, (_, i) => i * 6 * MIN));
    expect(m.creer).toHaveBeenCalledTimes(10);
  });

  it("(g) opposition (résultat « retenu ») : ligne écrite, jamais retentée", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false, retenu: "opposition" });
    const r = await passerInvitationsAutomatiques(MAINTENANT);
    expect(r.envoyees).toBe(0);
    expect(m.creer).toHaveBeenCalledTimes(1);
    expect(m.creer.mock.calls[0]![0].data.resultat).not.toBe("envoye");
    // le passage suivant voit la ligne et n'y touche plus
    vi.clearAllMocks();
    m.etat.mockResolvedValue(allume());
    m.candidats.mockResolvedValue([candidat(1)]);
    m.lignes.mockResolvedValue([{ apporteurId: id(1) }]);
    await passerInvitationsAutomatiques(MAINTENANT);
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("table absente (M1b pas encore en ligne) : rien, sans erreur", async () => {
    m.lignes.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await passerInvitationsAutomatiques(MAINTENANT)).toEqual({ envoyees: 0, ecartees: {} });
    expect(m.enqueue).not.toHaveBeenCalled();
  });
});

describe("programmerInvitationPageApresContresignature (déclencheur à la contresignature)", () => {
  const JOB = `apporteur-page-invitation-${id(1)}-r0-contresignature`;

  it("délai : 15 minutes exactement, passé à la file ; ligne de rang 0 écrite à l'enfilage", async () => {
    expect(DELAI_INVITATION_APRES_CONTRESIGNATURE_MS).toBe(15 * MIN);
    const r = await programmerInvitationPageApresContresignature(id(1), MAINTENANT);
    expect(r).toMatchObject({ statut: "programmee", jobId: JOB });
    expect(m.enqueue).toHaveBeenCalledTimes(1);
    const opts = m.enqueue.mock.calls[0]![4];
    expect(opts.delayMs).toBe(15 * MIN);
    expect(opts.jobId).toBe(JOB);
    expect(m.enqueue.mock.calls[0]![3]).toMatchObject({ variante: "invitation", rappel: 0 });
    const ligne = m.creer.mock.calls[0]![0].data;
    expect(ligne).toMatchObject({ apporteurId: id(1), rang: 0, source: "auto", jobId: JOB });
    // Les rappels J+5 / J+12 se comptent depuis l'envoi (+15 min).
    expect((ligne.enfileeAt as Date).getTime()).toBe(MAINTENANT.getTime() + 15 * MIN);
  });

  it("le jobId du rang 0 ne contient pas de date : même clé le lendemain (une seule invitation)", async () => {
    await programmerInvitationPageApresContresignature(id(1), MAINTENANT);
    const lendemain = new Date(MAINTENANT.getTime() + 24 * 60 * MIN);
    await passerInvitationsAutomatiques(lendemain);
    expect(m.enqueue.mock.calls[0]![4].jobId).toBe(m.enqueue.mock.calls[1]![4].jobId);
  });

  it("interrupteur éteint : l'e-mail n'est jamais envoyé, rien n'est écrit", async () => {
    m.etat.mockResolvedValue(allume(null));
    expect(await programmerInvitationPageApresContresignature(id(1), MAINTENANT)).toEqual({
      statut: "ignoree",
      raison: "eteint",
    });
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("contrat contresigné avant la date d'allumage : rien (aucune invitation rétroactive)", async () => {
    m.etat.mockResolvedValue(allume(new Date(SIGNE.getTime() + MIN)));
    expect(await programmerInvitationPageApresContresignature(id(1), MAINTENANT)).toMatchObject({
      raison: "avant_allumage",
    });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("idempotence : une ligne de rang 0 existe déjà, aucun second envoi", async () => {
    m.ligne0.mockResolvedValue({ id: "l" });
    expect(await programmerInvitationPageApresContresignature(id(1), MAINTENANT)).toMatchObject({
      raison: "deja",
    });
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("idempotence : un second appel sans effet (P2002 sur la ligne ignorée)", async () => {
    m.creer.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    await expect(
      programmerInvitationPageApresContresignature(id(1), MAINTENANT),
    ).resolves.toMatchObject({ statut: "programmee" });
  });

  it.each([
    ["refus", () => m.refus.mockResolvedValue({ depuis: new Date() }), "refus"],
    [
      "page déjà demandée",
      () => m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: null }),
      "page_demandee",
    ],
    ["brouillon commencé", () => m.brouillon.mockResolvedValue({ id: "b" }), "brouillon"],
    ["préavis", () => m.preavis.mockResolvedValue({ x: 1 }), "preavis"],
  ])(
    "annulation à l'enfilage — %s : rien n'est enfilé, aucune ligne écrite",
    async (_n, poser, motif) => {
      poser();
      expect(await programmerInvitationPageApresContresignature(id(1), MAINTENANT)).toEqual({
        statut: "ignoree",
        raison: motif,
      });
      expect(m.enqueue).not.toHaveBeenCalled();
      expect(m.creer).not.toHaveBeenCalled();
    },
  );
});
