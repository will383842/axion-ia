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
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: m.candidats, findUnique: m.apporteur },
    teamPageInvitation: { findMany: m.lignes, create: m.creer },
    teamMember: { findUnique: m.membre, findFirst: m.membreExemple },
    teamPageBrouillon: { findUnique: m.brouillon },
    siteSetting: { findUnique: m.reglage },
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

import { invitationAutoActive, passerInvitationsAutomatiques } from "../page-equipe-invitation";

const CLE = "equipe.invitation_auto";
const DEPUIS = new Date("2026-12-01T00:00:00Z");
// 7 décembre 2026, 09 h UTC
const MAINTENANT = new Date("2026-12-07T09:00:00Z");
const MIN = 60_000;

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
  m.creer.mockResolvedValue({});
  m.apporteur.mockImplementation(async ({ select }: { select: Record<string, boolean> }) =>
    "email" in select
      ? { email: "enc:claire@exemple.invalid", prenom: "enc:Claire" }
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

  it("(c) la borne haute est « maintenant moins 48 h » : J+1 rien, J+2 un envoi", async () => {
    await passerInvitationsAutomatiques(MAINTENANT);
    const lte = m.candidats.mock.calls[0]![0].where.signeParSocieteAt.lte as Date;
    expect(lte.getTime()).toBe(MAINTENANT.getTime() - 48 * 60 * MIN);
    // J+1 : la base ne rend aucun candidat (la borne l'exclut)
    vi.clearAllMocks();
    m.etat.mockResolvedValue(allume());
    m.candidats.mockResolvedValue([]);
    expect(await passerInvitationsAutomatiques(MAINTENANT)).toEqual({ envoyees: 0, ecartees: {} });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("(c) à J+2 : un envoi, le jobId de B3a2, et la ligne de rang 0", async () => {
    const r = await passerInvitationsAutomatiques(MAINTENANT);
    expect(r).toEqual({ envoyees: 1, ecartees: {} });
    expect(m.enqueue).toHaveBeenCalledTimes(1);
    const opts = m.enqueue.mock.calls[0]![4];
    expect(opts.jobId).toBe(`apporteur-page-invitation-${id(1)}-r0-20261207`);
    expect(m.creer).toHaveBeenCalledTimes(1);
    expect(m.creer.mock.calls[0]![0].data).toMatchObject({
      apporteurId: id(1),
      rang: 0,
      variante: "invitation",
      source: "auto",
      jobId: `apporteur-page-invitation-${id(1)}-r0-20261207`,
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
