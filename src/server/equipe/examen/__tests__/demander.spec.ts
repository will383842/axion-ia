/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const q = vi.hoisted(() => ({ add: vi.fn(), file: { present: true } }));
vi.mock("@/server/queue/queues", () => ({
  get equipeTextesQueue() {
    return q.file.present ? { add: q.add } : null;
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { demanderExamen } from "../demander";

const MEMBRE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MAINTENANT = new Date("2026-12-07T09:00:00Z");

function base(o: { enCours?: boolean; miseEnForme?: boolean; ceMois?: number } = {}) {
  return {
    teamPageExamen: {
      findFirst: vi.fn(async () => (o.enCours ? { id: "x" } : null)),
      count: vi.fn(async () => o.ceMois ?? 0),
      create: vi.fn(async () => ({ id: "ex-1" })),
      update: vi.fn(async () => ({})),
    },
    teamPageAmelioration: { findFirst: vi.fn(async () => (o.miseEnForme ? { id: "m" } : null)) },
  };
}
const lancer = (
  db: ReturnType<typeof base>,
  declencheur: "a_valider" | "console" = "a_valider",
  actif = true,
) =>
  demanderExamen(
    {
      memberId: MEMBRE,
      declencheur,
      demandePar: declencheur === "console" ? "admin-1" : "systeme",
    },
    { db: db as never, actif: async () => actif, maintenant: () => MAINTENANT },
  );

beforeEach(() => {
  q.add.mockReset().mockResolvedValue(undefined);
  q.file.present = true;
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/x");
});

describe("RED-4g · lancer l'examen", () => {
  it("passage à valider, interrupteur allumé ⇒ une ligne et une tâche examiner (jobId équipe-examen-<id>)", async () => {
    const db = base();
    expect(await lancer(db)).toEqual({ ok: true, id: "ex-1" });
    expect(db.teamPageExamen.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          memberId: MEMBRE,
          declencheur: "a_valider",
          demandePar: "systeme",
          etat: "en_attente",
        }),
      }),
    );
    expect(q.add).toHaveBeenCalledWith(
      "examiner",
      { tache: "examiner", ameliorationId: "ex-1", examenId: "ex-1" },
      { jobId: "equipe-examen-ex-1" },
    );
  });

  it("interrupteur éteint ⇒ rien : ni ligne, ni tâche", async () => {
    const db = base();
    expect(await lancer(db, "a_valider", false)).toEqual({ ok: false, motif: "eteint" });
    expect(db.teamPageExamen.create).not.toHaveBeenCalled();
    expect(q.add).not.toHaveBeenCalled();
  });

  it("troisième passage du mois ⇒ pas de tâche automatique ; la console relance quand même", async () => {
    const db = base({ ceMois: 2 });
    expect(await lancer(db)).toEqual({ ok: false, motif: "limite" });
    expect(q.add).not.toHaveBeenCalled();
    const db2 = base({ ceMois: 2 });
    expect(await lancer(db2, "console")).toEqual({ ok: true, id: "ex-1" });
    expect(db2.teamPageExamen.count).not.toHaveBeenCalled();
    expect(q.add).toHaveBeenCalledTimes(1);
  });

  it("deuxième passage du mois ⇒ encore permis ; le décompte ne lit que le mois en cours (Paris)", async () => {
    const db = base({ ceMois: 1 });
    expect(await lancer(db)).toEqual({ ok: true, id: "ex-1" });
    const where = (
      db.teamPageExamen.count.mock.calls[0] as unknown as [{ where: Record<string, unknown> }]
    )[0].where;
    expect(where).toMatchObject({ memberId: MEMBRE, declencheur: "a_valider" });
    expect((where["creeLe"] as { gte: Date }).gte.getTime()).toBeLessThanOrEqual(
      MAINTENANT.getTime(),
    );
  });

  it("« Relancer l'examen » refusé pendant une mise en forme en cours", async () => {
    const db = base({ miseEnForme: true });
    expect(await lancer(db, "console")).toEqual({ ok: false, motif: "mise_en_forme_en_cours" });
    expect(db.teamPageExamen.create).not.toHaveBeenCalled();
    // Les lignes de coût de l'examen lui-même ne comptent pas comme une mise en forme.
    const filtre = (
      db.teamPageAmelioration.findFirst.mock.calls[0] as unknown as [
        { where: { origineDemande: unknown } },
      ]
    )[0].where.origineDemande;
    expect(filtre).toEqual({ notIn: ["examen", "examen_reprise"] });
  });

  it("un examen déjà demandé bloque le suivant (double clic)", async () => {
    const db = base({ enCours: true });
    expect(await lancer(db, "console")).toEqual({ ok: false, motif: "deja_en_cours" });
    expect(q.add).not.toHaveBeenCalled();
  });

  it("file absente ⇒ la ligne est rendue « non rendu, file_absente », jamais d'exception", async () => {
    q.file.present = false;
    const db = base();
    expect(await lancer(db)).toEqual({ ok: true, id: "ex-1" });
    expect(db.teamPageExamen.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ verdict: "non_rendu", motif: "file_absente" }),
      }),
    );
  });

  it("un échec de mise en file n'empêche jamais « C'est bon pour moi » : ne lève pas", async () => {
    q.add.mockRejectedValue(new Error("redis"));
    const db = base();
    await expect(lancer(db)).resolves.toEqual({ ok: true, id: "ex-1" });
    expect(db.teamPageExamen.update).toHaveBeenCalled();
    const db2 = base();
    db2.teamPageExamen.create.mockRejectedValue(new Error("base"));
    await expect(lancer(db2)).resolves.toEqual({ ok: false, motif: "indisponible" });
  });

  it("base factice du build (stub.invalid) ⇒ indisponible, sans rien lire", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const db = base();
    expect(await lancer(db)).toEqual({ ok: false, motif: "indisponible" });
    expect(db.teamPageExamen.findFirst).not.toHaveBeenCalled();
  });
});
