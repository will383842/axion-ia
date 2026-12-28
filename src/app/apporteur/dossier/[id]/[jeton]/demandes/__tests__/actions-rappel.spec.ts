// @vitest-environment node
// [DEM-1e] L'action « J'ai rappelé le client » : garde du jeton, interrupteur, une seule écriture.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: vi.fn(),
  interrupteur: vi.fn(),
  trouve: vi.fn(),
  maj: vi.fn(),
  evenement: vi.fn(),
  doublon: vi.fn(),
  debit: vi.fn(),
  revalider: vi.fn(),
  presentation: vi.fn(),
  envoyer: vi.fn(),
  rediriger: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: h.revalider }));
vi.mock("next/navigation", () => ({ redirect: h.rediriger }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "iphash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: h.debit }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: h.dossier }));
vi.mock("@/features/apporteurs-reseau/signature", () => ({
  etatDeLaPage: (s: string) => (s === "signe" ? "signe" : "autre"),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: h.interrupteur,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findFirst: h.trouve, updateMany: h.maj },
    teamMemberEvent: { create: h.evenement, findFirst: h.doublon },
    presentationEntreprise: { create: h.presentation },
  },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.envoyer }));

import {
  formulaireEssaiPersonne,
  formulaireRappelPersonne,
  indiquerEssaiPersonneAction,
  indiquerRappelPersonneAction,
} from "../actions";

const APPORTEUR = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DEMANDE = "11111111-1111-4111-8111-111111111111";
const MEMBRE = "22222222-2222-4222-8222-222222222222";

function fd(sur: Record<string, string> = {}): FormData {
  const f = new FormData();
  const base: Record<string, string> = {
    id: APPORTEUR,
    jeton: "jeton",
    demandeId: DEMANDE,
    ...sur,
  };
  for (const [k, v] of Object.entries(base)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier.mockResolvedValue({ id: APPORTEUR, statut: "signe", restreint: false });
  h.interrupteur.mockResolvedValue(true);
  h.debit.mockResolvedValue({ allowed: true });
  h.trouve.mockResolvedValue({ id: DEMANDE, memberId: MEMBRE, regime: null });
  h.maj.mockResolvedValue({ count: 1 });
  h.evenement.mockResolvedValue({});
  h.doublon.mockResolvedValue(null);
});

describe("indiquerRappelPersonneAction [DEM-1e]", () => {
  it("écrit rappelPersonneAt une fois, pour CET apporteur, sans coordonnées manquantes ni appel déjà noté", async () => {
    const r = await indiquerRappelPersonneAction(fd());
    expect(r).toEqual({ ok: true });
    expect(h.maj).toHaveBeenCalledTimes(1);
    const arg = h.maj.mock.calls[0]![0];
    expect(arg.where).toEqual({
      id: DEMANDE,
      apporteurId: APPORTEUR,
      informe: "avec_coordonnees",
      rappelPersonneAt: null,
      rappelAxionAt: null,
    });
    expect(arg.data.rappelPersonneAt).toBeInstanceOf(Date);
    expect(Object.keys(arg.data)).toEqual(["rappelPersonneAt"]);
    expect(h.evenement).toHaveBeenCalledTimes(1);
    expect(h.evenement.mock.calls[0]![0].data).toMatchObject({
      memberId: MEMBRE,
      action: "demande.rappel_personne",
      actor: "collaborateur",
      details: { demandeId: DEMANDE },
    });
    expect(h.revalider).toHaveBeenCalled();
  });

  it("interrupteur éteint → refus, aucune écriture", async () => {
    h.interrupteur.mockResolvedValue(false);
    const r = await indiquerRappelPersonneAction(fd());
    expect(r).toEqual({ ok: false, message: "Cette fonction n'est pas disponible." });
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("jeton faux, dossier non signé ou restreint → refus neutre, aucune écriture", async () => {
    h.dossier.mockResolvedValue(null);
    expect((await indiquerRappelPersonneAction(fd())).ok).toBe(false);
    h.dossier.mockResolvedValue({ id: APPORTEUR, statut: "brouillon", restreint: false });
    expect((await indiquerRappelPersonneAction(fd())).ok).toBe(false);
    h.dossier.mockResolvedValue({ id: APPORTEUR, statut: "signe", restreint: true });
    expect((await indiquerRappelPersonneAction(fd())).ok).toBe(false);
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("demandeId qui n'est pas un UUID → refus", async () => {
    expect((await indiquerRappelPersonneAction(fd({ demandeId: "pas-un-uuid" }))).ok).toBe(false);
    expect(h.trouve).not.toHaveBeenCalled();
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("demande d'un autre apporteur ou sans coordonnées (non trouvée) → aucune écriture", async () => {
    h.trouve.mockResolvedValue(null);
    expect((await indiquerRappelPersonneAction(fd())).ok).toBe(false);
    expect(h.trouve.mock.calls[0]![0].where).toMatchObject({
      id: DEMANDE,
      apporteurId: APPORTEUR,
      informe: "avec_coordonnees",
    });
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("deux clics : une seule écriture, un seul événement", async () => {
    h.maj.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await indiquerRappelPersonneAction(fd());
    const r = await indiquerRappelPersonneAction(fd());
    expect(r.ok).toBe(true);
    expect(h.evenement).toHaveBeenCalledTimes(1);
  });

  it("limite de débit dépassée → refus, aucune écriture", async () => {
    h.debit.mockResolvedValue({ allowed: false });
    expect((await indiquerRappelPersonneAction(fd())).ok).toBe(false);
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("n'écrit ni présentation, ni déclaration, ni e-mail", async () => {
    await indiquerRappelPersonneAction(fd());
    expect(h.presentation).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("erreur de base (P2022…) → refus propre, sans exception", async () => {
    h.maj.mockRejectedValue(Object.assign(new Error("x"), { code: "P2022" }));
    await expect(indiquerRappelPersonneAction(fd())).resolves.toMatchObject({ ok: false });
  });
});

describe("indiquerEssaiPersonneAction : « J'ai essayé, pas de réponse »", () => {
  it("écrit l'événement et JAMAIS rappelPersonneAt", async () => {
    const r = await indiquerEssaiPersonneAction(fd());
    expect(r).toEqual({ ok: true });
    expect(h.maj).not.toHaveBeenCalled();
    expect(h.evenement).toHaveBeenCalledTimes(1);
    expect(h.evenement.mock.calls[0]![0].data).toMatchObject({
      memberId: MEMBRE,
      action: "demande.essai_personne",
      actor: "collaborateur",
      details: { demandeId: DEMANDE },
    });
  });

  it("mêmes contrôles de propriétaire : jeton, UUID, demande d'un autre apporteur → rien d'écrit", async () => {
    h.dossier.mockResolvedValue(null);
    expect((await indiquerEssaiPersonneAction(fd())).ok).toBe(false);
    h.dossier.mockResolvedValue({ id: APPORTEUR, statut: "signe", restreint: false });
    expect((await indiquerEssaiPersonneAction(fd({ demandeId: "x" }))).ok).toBe(false);
    h.trouve.mockResolvedValue(null);
    expect((await indiquerEssaiPersonneAction(fd())).ok).toBe(false);
    expect(h.trouve.mock.calls[0]![0].where).toMatchObject({
      apporteurId: APPORTEUR,
      informe: "avec_coordonnees",
    });
    expect(h.evenement).not.toHaveBeenCalled();
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("garde-fous serveur de la voisine : aucun appel noté, pas repris", async () => {
    await indiquerEssaiPersonneAction(fd());
    expect(h.trouve.mock.calls[0]![0].where).toEqual({
      id: DEMANDE,
      apporteurId: APPORTEUR,
      informe: "avec_coordonnees",
      rappelPersonneAt: null,
      rappelAxionAt: null,
      repriseAt: null,
    });
  });

  it("interrupteur éteint → refus neutre, aucune écriture", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect((await indiquerEssaiPersonneAction(fd())).ok).toBe(false);
    expect(h.evenement).not.toHaveBeenCalled();
  });

  it("régime garde → refus, aucune écriture", async () => {
    h.trouve.mockResolvedValue({ id: DEMANDE, memberId: MEMBRE, regime: "garde_v3" });
    expect(await indiquerEssaiPersonneAction(fd())).toEqual({
      ok: false,
      message: "Cette action n'est pas disponible.",
    });
    expect(h.evenement).not.toHaveBeenCalled();
  });

  it("double clic : un événement identique de moins de 15 minutes existe → succès, rien d'écrit", async () => {
    h.doublon.mockResolvedValue({ id: "e1" });
    expect(await indiquerEssaiPersonneAction(fd())).toEqual({ ok: true });
    expect(h.evenement).not.toHaveBeenCalled();
    const w = h.doublon.mock.calls[0]![0].where;
    expect(w).toMatchObject({ action: "demande.essai_personne", memberId: MEMBRE });
    expect(w.details).toEqual({ path: ["demandeId"], equals: DEMANDE });
    const limite = (w.createdAt.gte as Date).getTime();
    expect(Date.now() - limite).toBeGreaterThanOrEqual(14 * 60 * 1000);
    expect(Date.now() - limite).toBeLessThanOrEqual(16 * 60 * 1000);
  });

  it("deux clics de suite : le second ne crée rien de plus", async () => {
    await indiquerEssaiPersonneAction(fd());
    h.doublon.mockResolvedValue({ id: "e1" });
    await indiquerEssaiPersonneAction(fd());
    expect(h.evenement).toHaveBeenCalledTimes(1);
  });

  it("clé de débit distincte de « J'ai parlé »", async () => {
    await indiquerEssaiPersonneAction(fd());
    await indiquerRappelPersonneAction(fd());
    expect(h.debit.mock.calls[0]![0]).toBe("apporteur-demandes:essai:iphash");
    expect(h.debit.mock.calls[1]![0]).toBe("apporteur-demandes:rappel:iphash");
  });
});

describe("formulaires de la page : jamais de refus muet", () => {
  const PAGE = `/apporteur/dossier/${APPORTEUR}/jeton/demandes`;
  const refus = (code: string) => `${PAGE}?geste=${code}&demande=${DEMANDE}#demande-${DEMANDE}`;

  it("trop d'essais : « J'ai parlé » et « J'ai essayé » le disent", async () => {
    h.debit.mockResolvedValue({ allowed: false });
    await formulaireRappelPersonne(fd());
    await formulaireEssaiPersonne(fd());
    expect(h.rediriger.mock.calls).toEqual([[refus("geste_refuse")], [refus("essai_refuse")]]);
  });

  it("réglage éteint : la phrase « pas disponible »", async () => {
    h.interrupteur.mockResolvedValue(false);
    await formulaireRappelPersonne(fd());
    expect(h.rediriger).toHaveBeenCalledWith(refus("geste_indisponible"));
  });

  it("succès : retour à la page SANS code, l'ancien message d'échec disparaît", async () => {
    await formulaireRappelPersonne(fd());
    await formulaireEssaiPersonne(fd());
    const propre = `${PAGE}#demande-${DEMANDE}`;
    expect(h.rediriger.mock.calls).toEqual([[propre], [propre]]);
  });

  it("succès avec un lien mal formé : aucune redirection", async () => {
    await formulaireRappelPersonne(fd({ jeton: "a/b" }));
    expect(h.rediriger).not.toHaveBeenCalled();
  });
});
