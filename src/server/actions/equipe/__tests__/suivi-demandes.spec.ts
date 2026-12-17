/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as "super_admin" | "admin" | null,
  actif: true,
  lire: vi.fn(),
  changer: vi.fn(),
  lever: vi.fn(),
  creer: vi.fn(),
  demande: vi.fn(),
  event: vi.fn(),
  presentation: vi.fn(),
  reservation: vi.fn(),
  clore: vi.fn(),
  blocages: vi.fn(),
  presFind: vi.fn(),
  ecrits: [] as string[],
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/equipe-garde", () => ({
  exigerAdministrateur: async () => {
    if (!h.role) throw new Error("unauthorized");
    return { userId: "adm-1", role: h.role };
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => h.actif,
}));
vi.mock("@/server/equipe/demandes/garde-repository", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/demandes/garde-repository")>()),
  lireGarde: h.lire,
  changerEtatGarde: h.changer,
  leverBlocage: h.lever,
  creerBlocage: h.creer,
}));
vi.mock("@/lib/prisma", () => {
  const base = {
    teamMemberDemande: { findUnique: h.demande },
    teamMemberEvent: { create: h.event },
    presentationEntreprise: { updateMany: h.presentation, findUnique: h.presFind },
    presentationReservation: { findFirst: h.reservation },
    apporteurBlocageDeclaration: { count: h.blocages },
  };
  return {
    prisma: {
      ...base,
      // Simule la transaction : les écritures faites dans `f` ne comptent (`h.valides`) que si `f` aboutit.
      $transaction: async (f: (tx: typeof base) => Promise<unknown>) => {
        const avant = h.ecrits.length;
        try {
          return await f(base);
        } catch (e) {
          h.ecrits.length = avant; // annulation
          throw e;
        }
      },
    },
  };
});
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  cloreReservationSansDroit: h.clore,
}));

import {
  derogerDemande,
  fausseDeclarationDemande,
  leverBlocageDemande,
  motifValide,
  rienASignalerDemande,
} from "@/server/equipe/demandes/suivi-gestes";

const ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-17T10:00:00.000Z");
const MOTIF = "erreur de saisie côté équipe, vérifié au dossier";

const GESTES = [
  ["dérogation", () => derogerDemande(ID, MOTIF, NOW)],
  ["rien à signaler", () => rienASignalerDemande(ID, MOTIF, NOW)],
  ["fausse déclaration", () => fausseDeclarationDemande(ID, MOTIF, NOW)],
  ["lever le blocage", () => leverBlocageDemande(ID, MOTIF, NOW)],
] as const;

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
  h.actif = true;
  h.lire.mockResolvedValue({
    etat: "REPRISE",
    repriseAt: new Date("2026-12-16T10:00:00.000Z"),
    regime: "garde_v3",
  });
  h.changer.mockResolvedValue({ ok: true, etat: "RESERVEE" });
  h.lever.mockResolvedValue(true);
  h.creer.mockResolvedValue({ ok: true, cree: true });
  h.demande.mockResolvedValue({
    memberId: "m1",
    apporteurId: "a1",
    siren: "123456789",
    affectationEmpreinteEmail: null,
    presentationId: "p1",
    creeAt: new Date("2026-12-10T08:00:00.000Z"),
  });
  h.reservation.mockResolvedValue(null);
  h.blocages.mockResolvedValue(0);
  h.presFind.mockResolvedValue({
    recueAt: new Date("2026-12-10T08:00:00.000Z"),
    statut: "reservee",
    confirmeeAt: null,
  });
  h.ecrits.length = 0;
});

describe("gestes super admin du suivi des gardes [L7]", () => {
  it.each(GESTES)(
    "%s : un administrateur simple est refusé, sans aucune lecture ni écriture",
    async (_n, geste) => {
      h.role = "admin";
      const r = await geste();
      expect(r.ok).toBe(false);
      expect(h.lire).not.toHaveBeenCalled();
      expect(h.changer).not.toHaveBeenCalled();
      expect(h.lever).not.toHaveBeenCalled();
      expect(h.event).not.toHaveBeenCalled();
    },
  );

  it.each(GESTES)("%s : sans session, refusé", async (_n, geste) => {
    h.role = null;
    expect((await geste()).ok).toBe(false);
    expect(h.changer).not.toHaveBeenCalled();
  });

  it.each(GESTES)("%s : interrupteur éteint, refusé avant toute écriture", async (_n, geste) => {
    h.actif = false;
    const r = await geste();
    expect(r.ok).toBe(false);
    expect(h.changer).not.toHaveBeenCalled();
    expect(h.lever).not.toHaveBeenCalled();
  });

  it("dérogation : change l'état, lève le blocage, journalise sans nom", async () => {
    const r = await derogerDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(true);
    expect(h.changer).toHaveBeenCalledWith(
      ID,
      "RESERVEE",
      { derogationAt: NOW, derogationPar: "adm-1", derogationMotif: MOTIF },
      expect.anything(),
    );
    expect(h.lever).toHaveBeenCalledWith(ID, "adm-1", MOTIF, NOW, expect.anything());
    expect(h.event.mock.calls[0]![0].data).toMatchObject({
      action: "demande.derogation",
      actor: "adm-1",
      details: { demandeId: ID, motif: MOTIF },
    });
  });

  it("dérogation refusée après 7 jours de reprise", async () => {
    h.lire.mockResolvedValue({ etat: "REPRISE", repriseAt: new Date("2026-12-01T10:00:00.000Z") });
    const r = await derogerDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(false);
    expect(h.changer).not.toHaveBeenCalled();
  });

  it("dérogation : état refusé par le dépôt (déjà traitée) = aucun blocage levé", async () => {
    h.changer.mockResolvedValue({ ok: false, motif: "transition_interdite" });
    expect((await derogerDemande(ID, MOTIF, NOW)).ok).toBe(false);
    expect(h.lever).not.toHaveBeenCalled();
    expect(h.event).not.toHaveBeenCalled();
  });

  it("rien à signaler : revient à l'état d'avant", async () => {
    h.lire.mockResolvedValue({
      etat: "A_VERIFIER",
      regime: "garde_v3",
      rappelPersonneAt: NOW,
      rappelPersonneIssue: "joint",
      verification: "a_verifier",
    });
    const r = await rienASignalerDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(true);
    expect(h.changer).toHaveBeenCalledWith(
      ID,
      "RESERVEE",
      expect.objectContaining({ verification: "rien_a_signaler", verificationPar: "adm-1" }),
      expect.anything(),
    );
  });

  it("rien à signaler : refusé si la demande n'est pas « à vérifier »", async () => {
    expect((await rienASignalerDemande(ID, MOTIF, NOW)).ok).toBe(false);
    expect(h.changer).not.toHaveBeenCalled();
  });

  it("fausse déclaration : annule, termine la présentation, bloque 60 jours", async () => {
    const r = await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(true);
    expect(h.changer).toHaveBeenCalledWith(
      ID,
      "ANNULEE",
      expect.objectContaining({
        verification: "fausse_declaration",
      }),
      expect.anything(),
    );
    expect(h.clore).toHaveBeenCalledWith(
      "p1",
      new Date("2026-12-10T08:00:00.000Z"),
      expect.anything(),
    );
    expect(h.presentation).toHaveBeenCalledWith({
      where: { id: "p1", statut: "reservee" },
      data: { statut: "terminee" },
    });
    expect(h.creer).toHaveBeenCalledWith(
      expect.objectContaining({
        motif: "fausse_declaration",
        debutAt: NOW,
        finAt: new Date(NOW.getTime() + 60 * 86_400_000),
      }),
      expect.anything(),
    );
  });

  it("fausse déclaration : 6 mois si un rendez-vous a été pris", async () => {
    h.reservation.mockResolvedValue({ rendezVousPrisAt: NOW, valideeAt: null });
    await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(h.creer).toHaveBeenCalledWith(
      expect.objectContaining({ finAt: new Date(NOW.getTime() + 183 * 86_400_000) }),
      expect.anything(),
    );
  });

  it("dérogation : blocage non levé alors qu'il existe = erreur claire", async () => {
    h.lever.mockResolvedValue(false);
    h.blocages.mockResolvedValue(1);
    const r = await derogerDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(false);
    expect(h.event).toHaveBeenCalled();
  });

  it("journal en échec : le geste échoue", async () => {
    h.event.mockRejectedValueOnce(new Error("db"));
    expect((await leverBlocageDemande(ID, MOTIF, NOW)).ok).toBe(false);
  });

  it("fausse déclaration : le journal échoue = RIEN n'est écrit (une seule transaction)", async () => {
    h.changer.mockImplementation(async () => {
      h.ecrits.push("etat");
      return { ok: true, etat: "ANNULEE" };
    });
    h.clore.mockImplementation(async () => void h.ecrits.push("reservation"));
    h.presentation.mockImplementation(async () => void h.ecrits.push("presentation"));
    h.creer.mockImplementation(async () => {
      h.ecrits.push("blocage");
      return { ok: true, cree: true };
    });
    h.event.mockRejectedValueOnce(new Error("db"));
    const r = await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(false);
    expect(h.ecrits).toEqual([]);
    // Rejouable : la deuxième fois, tout passe.
    h.event.mockResolvedValue({});
    expect((await fausseDeclarationDemande(ID, MOTIF, NOW)).ok).toBe(true);
    expect(h.ecrits).toEqual(["etat", "reservation", "presentation", "blocage"]);
  });

  it.each([
    ["dérogation", () => derogerDemande(ID, MOTIF, NOW)],
    ["rien à signaler", () => rienASignalerDemande(ID, MOTIF, NOW)],
    ["lever le blocage", () => leverBlocageDemande(ID, MOTIF, NOW)],
  ] as const)("%s : le journal échoue = rien n'est écrit", async (_n, geste) => {
    h.lire.mockResolvedValue({
      etat: "A_VERIFIER",
      regime: "garde_v3",
      rappelPersonneAt: NOW,
      rappelPersonneIssue: "joint",
      verification: "a_verifier",
      repriseAt: NOW,
    });
    h.changer.mockImplementation(async () => {
      h.ecrits.push("etat");
      return { ok: true, etat: "RESERVEE" };
    });
    h.lever.mockImplementation(async () => {
      h.ecrits.push("blocage");
      return true;
    });
    h.event.mockRejectedValueOnce(new Error("db"));
    expect((await geste()).ok).toBe(false);
    expect(h.ecrits).toEqual([]);
  });

  it("fausse déclaration : réservation validée = refusée, rien n'est écrit", async () => {
    h.reservation.mockResolvedValue({ rendezVousPrisAt: NOW, valideeAt: NOW });
    const r = await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.erreur).toMatch(/validée/);
    expect(h.changer).not.toHaveBeenCalled();
    expect(h.clore).not.toHaveBeenCalled();
    expect(h.creer).not.toHaveBeenCalled();
    expect(h.event).not.toHaveBeenCalled();
  });

  it("fausse déclaration : présentation confirmée = refusée", async () => {
    h.presFind.mockResolvedValue({ recueAt: NOW, statut: "confirmee", confirmeeAt: NOW });
    expect((await fausseDeclarationDemande(ID, MOTIF, NOW)).ok).toBe(false);
    expect(h.changer).not.toHaveBeenCalled();
  });

  it("fausse déclaration : la borne est la réception de la PRÉSENTATION", async () => {
    await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(h.clore.mock.calls[0]![1]).toEqual(new Date("2026-12-10T08:00:00.000Z"));
    h.clore.mockClear();
    h.presFind.mockResolvedValue({
      recueAt: new Date("2026-12-11T09:00:00.000Z"),
      statut: "reservee",
      confirmeeAt: null,
    });
    await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(h.clore.mock.calls[0]![1]).toEqual(new Date("2026-12-11T09:00:00.000Z"));
  });

  it("fausse déclaration : échec du blocage = message distinct, rien d'écrit", async () => {
    h.creer.mockResolvedValue({ ok: false, motif: "indisponible" });
    const r = await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.erreur).not.toMatch(/sans SIREN/);
    expect(h.event).not.toHaveBeenCalled();
  });

  it("fausse déclaration : sans SIREN ni empreinte, annulée sans blocage", async () => {
    h.demande.mockResolvedValue({
      memberId: "m1",
      apporteurId: "a1",
      siren: null,
      affectationEmpreinteEmail: null,
      presentationId: "p1",
      creeAt: NOW,
    });
    const r = await fausseDeclarationDemande(ID, MOTIF, NOW);
    expect(r.ok).toBe(true);
    expect(h.creer).not.toHaveBeenCalled();
  });

  it("fausse déclaration : si l'état a bougé, rien n'est annulé", async () => {
    h.changer.mockResolvedValue({ ok: false, motif: "concurrence" });
    expect((await fausseDeclarationDemande(ID, MOTIF, NOW)).ok).toBe(false);
    expect(h.presentation).not.toHaveBeenCalled();
    expect(h.creer).not.toHaveBeenCalled();
  });

  it("lever le blocage : aucun blocage en vigueur = refus", async () => {
    h.lever.mockResolvedValue(false);
    expect((await leverBlocageDemande(ID, MOTIF, NOW)).ok).toBe(false);
    expect(h.event).not.toHaveBeenCalled();
  });

  it("lever le blocage : journalisé", async () => {
    expect((await leverBlocageDemande(ID, MOTIF, NOW)).ok).toBe(true);
    expect(h.event.mock.calls[0]![0].data.action).toBe("demande.blocage_leve");
  });

  it("identifiant illisible : refusé", async () => {
    expect((await derogerDemande("pas-un-uuid", MOTIF, NOW)).ok).toBe(false);
  });
});

describe("motif : 15 caractères, sans nom ni coordonnée [L7]", () => {
  it.each([
    ["trop court", "erreur"],
    ["adresse e-mail", "écrit à marie.dupont@exemple.fr hier"],
    ["numéro de téléphone", "rappelé au 06 12 34 56 78 hier"],
    ["numéro collé", "numéro 0612345678 donné"],
    ["lien", "voir https://exemple.fr/page ok"],
  ])("refuse : %s", (_n, texte) => {
    expect(motifValide(texte).ok).toBe(false);
  });
  it("accepte un motif ordinaire, nettoyé des espaces en trop", () => {
    expect(motifValide("  erreur   de saisie côté équipe ")).toEqual({
      ok: true,
      motif: "erreur de saisie côté équipe",
    });
  });
  it("accepte une date avec année", () => {
    expect(motifValide("rendez-vous du 12/01/2027 14 h confirmé").ok).toBe(true);
    expect(motifValide("rendez-vous du 12-01-2027 confirmé au dossier").ok).toBe(true);
  });
  it("accepte une date et un nombre court", () => {
    expect(motifValide("rendez-vous du 12/01 confirmé en 2 appels").ok).toBe(true);
  });
});
