import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/queue/queues", () => ({ equipeTextesQueue: null }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { demanderPreparation } from "../demander";

const V3 = "team-publication-apporteur-v3";

function faux(m: Record<string, unknown> | null, recente: unknown = null) {
  const tx = {
    teamMember: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    teamPageAmelioration: { create: vi.fn().mockResolvedValue({ id: "chef1" }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const db = {
    teamMember: {
      findUnique: vi.fn().mockResolvedValue(m),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    teamPageAmelioration: {
      findFirst: vi.fn().mockResolvedValue(recente),
      update: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { db: db as never, tx, raw: db };
}

const FICHE = {
  id: "m1",
  status: "en_apercu",
  apporteurReseauId: "d1",
  publicationConsentVersion: V3,
  publicationConsentAt: new Date(),
  erasureRequestedAt: null,
};

let queue: { add: ReturnType<typeof vi.fn> };
beforeEach(() => {
  queue = { add: vi.fn().mockResolvedValue({}) };
});

describe("demanderPreparation (lot 5)", () => {
  it("interrupteur éteint : rien lu, rien écrit, aucune tâche (comportement actuel inchangé)", async () => {
    const { db, raw, tx } = faux(FICHE);
    const r = await demanderPreparation(
      { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
      { db, actif: async () => false, queue },
    );
    expect(r).toEqual({ ok: false, motif: "eteint" });
    expect(raw.teamMember.findUnique).not.toHaveBeenCalled();
    expect(raw.$transaction).not.toHaveBeenCalled();
    expect(tx.teamMember.updateMany).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("sans accord v3 (v2) : la préparation démarre quand même, l'accord n'est qu'une information", async () => {
    const { db, raw } = faux({
      ...FICHE,
      publicationConsentVersion: "team-publication-apporteur-v2",
    });
    const r = await demanderPreparation(
      { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
      { db, actif: async () => true, queue },
    );
    expect(r.ok).toBe(true);
    expect(raw.$transaction).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalled();
  });

  it("fiche a_valider sans accord v3 (ni version ni date) : ok:true", async () => {
    const { db } = faux({
      ...FICHE,
      status: "a_valider",
      publicationConsentVersion: null,
      publicationConsentAt: null,
    });
    const r = await demanderPreparation(
      { memberId: "m1", origine: "correction_console", demandePar: "personne" },
      { db, actif: async () => true, queue },
    );
    expect(r.ok).toBe(true);
  });

  it("allumé + v3 : la fiche passe en « en_preparation », une ligne chef, une tâche, jamais « publie »", async () => {
    const { db, tx } = faux(FICHE);
    const r = await demanderPreparation(
      { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
      { db, actif: async () => true, queue },
    );
    expect(r).toEqual({ ok: true, id: "chef1" });
    expect(tx.teamMember.updateMany.mock.calls[0]![0].data).toEqual({ status: "en_preparation" });
    expect(tx.teamPageAmelioration.create.mock.calls[0]![0].data.nature).toBe("chef");
    expect(queue.add).toHaveBeenCalledWith(
      "chef",
      { tache: "chef", ameliorationId: "chef1" },
      { jobId: "equipe-chef-chef1" },
    );
    // Codes seulement : aucun nom, e-mail ni texte dans l'événement.
    const ev = JSON.stringify(tx.teamMemberEvent.create.mock.calls[0]![0]);
    expect(ev).not.toMatch(/@|prenom|nom"/i);
  });

  it("double clic : une préparation déjà posée bloque la seconde", async () => {
    const { db, raw } = faux(FICHE, { id: "chef0" });
    const r = await demanderPreparation(
      { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
      { db, actif: async () => true, queue },
    );
    expect(r).toEqual({ ok: false, motif: "deja_en_cours" });
    expect(raw.$transaction).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("deux appels concurrents : la fiche déjà changée (count 0) ne pose ni ligne ni tâche", async () => {
    const { db, tx } = faux(FICHE);
    tx.teamMember.updateMany.mockResolvedValue({ count: 0 });
    const r = await demanderPreparation(
      { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
      { db, actif: async () => true, queue },
    );
    expect(r.ok).toBe(false);
    expect(tx.teamPageAmelioration.create).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("correction depuis la console : seulement depuis « a_valider »", async () => {
    const { db } = faux({ ...FICHE, status: "en_apercu" });
    const r = await demanderPreparation(
      { memberId: "m1", origine: "correction_console", demandePar: "admin1" },
      { db, actif: async () => true, queue },
    );
    expect(r).toEqual({ ok: false, motif: "statut_inattendu" });
  });

  it("file absente : la fiche retrouve son statut, aucune tâche perdue en silence", async () => {
    const { db, raw } = faux(FICHE);
    const r = await demanderPreparation(
      { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
      { db, actif: async () => true, queue: null },
    );
    expect(r).toEqual({ ok: false, motif: "indisponible" });
    expect(raw.teamMember.updateMany.mock.calls[0]![0].data).toEqual({ status: "en_apercu" });
  });

  it("fiche d'effacement ou sans apporteur : refusée", async () => {
    for (const m of [
      { ...FICHE, erasureRequestedAt: new Date() },
      { ...FICHE, apporteurReseauId: null },
      null,
    ]) {
      const { db } = faux(m);
      const r = await demanderPreparation(
        { memberId: "m1", origine: "preparation_apporteur", demandePar: "personne" },
        { db, actif: async () => true, queue },
      );
      expect(r).toEqual({ ok: false, motif: "fiche_absente" });
    }
  });
});
