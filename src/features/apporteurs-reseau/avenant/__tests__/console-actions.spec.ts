import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  appels: [] as string[],
  manque: null as string | null,
  traces: [] as unknown[],
}));

vi.mock("@/auth", () => ({ auth: vi.fn(async () => etat.session) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: vi.fn(async (x: { data: unknown }) => {
        etat.traces.push(x.data);
      }),
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => true }));
vi.mock("../../interrupteur-contrat-2-13", () => ({ contrat2_13Actif: () => true }));
vi.mock("../console", () => ({
  ficheManquante: vi.fn(async () => etat.manque),
  proposerAvenant: vi.fn(async () => {
    etat.appels.push("proposer");
    return { ok: true, message: "ok" };
  }),
  lireEligiblesAvenant: vi.fn(async () => {
    etat.appels.push("apercu");
    return [{ id: "A1", nom: "Camille Durand", versionSignee: "2.6" }];
  }),
  proposerAvenantATous: vi.fn(async () => {
    etat.appels.push("tous");
    return { ok: true, proposes: 1, enEchec: 0, message: "1" };
  }),
  relancerAvenant: vi.fn(async () => {
    etat.appels.push("relancer");
    return { ok: true, message: "ok" };
  }),
  enregistrerAcceptationAvenant: vi.fn(async () => {
    etat.appels.push("enregistrer");
    return { ok: true, message: "ok" };
  }),
  retirerPropositionAvenant: vi.fn(async () => {
    etat.appels.push("retirer");
    return { ok: true, message: "Proposition retirée : vous pouvez la refaire." };
  }),
}));

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { retirerPropositionAvenant } from "../console";

import {
  apercuTousEligiblesAction,
  enregistrerAcceptationAvenantAction,
  proposerAvenantAction,
  proposerAvenantATousAction,
  relancerAvenantAction,
  retirerPropositionAvenantAction,
} from "../console-actions";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";

beforeEach(() => {
  vi.clearAllMocks();
  etat.session = null;
  etat.appels = [];
  etat.traces = [];
});

describe("actions avenant : session et droit « contresigner »", () => {
  it("sans session : tout est refusé, rien n'est appelé", async () => {
    expect(await proposerAvenantAction({ apporteurId: ID })).toMatchObject({ ok: false });
    expect(await apercuTousEligiblesAction()).toMatchObject({ ok: false });
    expect(await proposerAvenantATousAction()).toMatchObject({ ok: false });
    expect(await relancerAvenantAction({ apporteurId: ID })).toMatchObject({ ok: false });
    expect(await enregistrerAcceptationAvenantAction({ apporteurId: ID })).toMatchObject({
      ok: false,
    });
    expect(etat.appels).toEqual([]);
  });

  it("rôle sans le droit : refus « Réservé aux administrateurs. »", async () => {
    etat.session = { user: { id: "U1", role: "reader" } };
    expect(await proposerAvenantAction({ apporteurId: ID })).toMatchObject({
      ok: false,
      message: "Réservé aux administrateurs.",
    });
    expect(etat.appels).toEqual([]);
  });

  it("administrateur : l'action passe, avec un UUID valide seulement", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    expect(await proposerAvenantAction({ apporteurId: "pas-un-uuid" })).toMatchObject({
      ok: false,
    });
    expect(await proposerAvenantAction({ apporteurId: ID })).toMatchObject({ ok: true });
    expect(etat.appels).toEqual(["proposer"]);
  });

  it("aperçu et « proposer à tous » passent pour un administrateur", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    expect(await apercuTousEligiblesAction()).toMatchObject({ ok: true });
    expect(await proposerAvenantATousAction()).toMatchObject({ ok: true });
    expect(etat.appels).toEqual(["apercu", "tous"]);
  });
});

describe("dépôt sans e-mail : une trace au journal d'activité", () => {
  it("un seul, puis tous : auteur et geste ; avec e-mail, aucune trace", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    await proposerAvenantAction({ apporteurId: ID });
    await proposerAvenantATousAction(4);
    expect(etat.traces).toEqual([]);
    await proposerAvenantAction({ apporteurId: ID, sansEmail: true });
    await proposerAvenantATousAction(4, true);
    const commun = {
      adminUserId: "U1",
      action: "apporteur_avenant.depose_sans_email",
      targetType: "apporteur_reseau",
    };
    expect(etat.traces).toEqual([
      { ...commun, targetId: ID, changes: {} },
      { ...commun, targetId: null, changes: { numero: 4, proposes: 1, enEchec: 0 } },
    ]);
  });
});

describe("avenant n° 4 : l'aperçu « à tous »", () => {
  it("fiche des commissions absente : refus dès l'aperçu, aucune liste lue", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    etat.manque = "fiche absente";
    expect(await apercuTousEligiblesAction(4)).toEqual({ ok: false, message: "fiche absente" });
    expect(etat.appels).toEqual([]);
    etat.manque = null;
    expect(await apercuTousEligiblesAction(4)).toMatchObject({ ok: true });
  });
});

describe("retirerPropositionAvenantAction", () => {
  it("sans session : refusé, le domaine n'est pas appelé", async () => {
    expect(await retirerPropositionAvenantAction({ apporteurId: ID })).toMatchObject({
      ok: false,
    });
    expect(retirerPropositionAvenant).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rôle sans le droit : refus « Réservé aux administrateurs. »", async () => {
    etat.session = { user: { id: "U1", role: "reader" } };
    expect(await retirerPropositionAvenantAction({ apporteurId: ID })).toMatchObject({
      ok: false,
      message: "Réservé aux administrateurs.",
    });
    expect(retirerPropositionAvenant).not.toHaveBeenCalled();
  });

  it("UUID invalide : refus « Apporteur inconnu. » sans appeler le domaine", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    expect(await retirerPropositionAvenantAction({ apporteurId: "pas-un-uuid" })).toMatchObject({
      ok: false,
      message: "Apporteur inconnu.",
    });
    expect(retirerPropositionAvenant).not.toHaveBeenCalled();
  });

  it("succès : retire la proposition et rafraîchit la liste et la fiche", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    expect(await retirerPropositionAvenantAction({ apporteurId: ID })).toEqual({
      ok: true,
      message: "Proposition retirée : vous pouvez la refaire.",
    });
    expect(retirerPropositionAvenant).toHaveBeenCalledWith(ID);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/[adminPrefix]/apporteurs", "page");
    expect(revalidatePath).toHaveBeenCalledWith(`/[locale]/[adminPrefix]/apporteurs/${ID}`, "page");
  });

  it("erreur du domaine : capturée, message exact, aucun rafraîchissement", async () => {
    etat.session = { user: { id: "U1", role: "super_admin" } };
    vi.mocked(retirerPropositionAvenant).mockRejectedValueOnce(new Error("panne"));
    expect(await retirerPropositionAvenantAction({ apporteurId: ID })).toEqual({
      ok: false,
      message: "La proposition n'a pas pu être retirée.",
    });
    expect(vi.mocked(Sentry.captureException)).toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
