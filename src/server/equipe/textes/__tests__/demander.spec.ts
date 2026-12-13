/**
 * @vitest-environment node
 *
 * RED-1c : demander une amélioration. Éteint ⇒ rien d'écrit ; double clic ⇒ `deja_en_cours` ; file nulle ⇒ `repli`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  actif: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  add: vi.fn(),
  file: { current: null as { add: (...a: unknown[]) => unknown } | null },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { teamPageAmelioration: { findFirst: m.findFirst, create: m.create, update: m.update } },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { redactionAuto: "equipe.redaction_auto" },
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/server/queue/queues", () => ({
  get equipeTextesQueue() {
    return m.file.current;
  },
}));

import { LIBELLE_ATTENTE, LIBELLE_PRET, LIBELLE_REPLI } from "../libelles";
import { demanderAmelioration, lireEtatAmelioration } from "../demander";

const demande = {
  memberId: "m1",
  origine: "envoi_reponses" as const,
  demandePar: "personne",
};

describe("demanderAmelioration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.file.current = { add: m.add };
    m.actif.mockResolvedValue(true);
    m.findFirst.mockResolvedValue(null);
    m.create.mockResolvedValue({ id: "a1" });
    m.add.mockResolvedValue({});
    delete process.env["DATABASE_URL"];
  });

  it("interrupteur éteint : aucune ligne, aucune tâche", async () => {
    m.actif.mockResolvedValue(false);
    expect(await demanderAmelioration(demande)).toEqual({ ok: false, motif: "eteint" });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.add).not.toHaveBeenCalled();
  });

  it("une demande récente en attente ou en cours : deja_en_cours", async () => {
    m.findFirst.mockResolvedValue({ id: "a0" });
    expect(await demanderAmelioration(demande)).toEqual({ ok: false, motif: "deja_en_cours" });
    const where = m.findFirst.mock.calls[0]![0].where;
    expect(where.memberId).toBe("m1");
    expect(where.nature).toBe("amelioration");
    expect(where.etat).toEqual({ in: ["en_attente", "en_cours"] });
    expect(where.creeLe.gte).toBeInstanceOf(Date);
    expect(m.create).not.toHaveBeenCalled();
    expect(m.add).not.toHaveBeenCalled();
  });

  it("crée la ligne puis pose la tâche au jobId déterministe, sans deux-points", async () => {
    expect(await demanderAmelioration(demande)).toEqual({ ok: true, id: "a1" });
    expect(m.create.mock.calls[0]![0].data).toMatchObject({
      memberId: "m1",
      nature: "amelioration",
      etat: "en_attente",
      origineDemande: "envoi_reponses",
      demandeePar: "personne",
    });
    expect(m.add).toHaveBeenCalledWith(
      "ameliorer",
      { tache: "ameliorer", ameliorationId: "a1" },
      { jobId: "equipe-textes-a1" },
    );
  });

  it("file nulle (build) : la ligne passe en repli, motif file_absente", async () => {
    m.file.current = null;
    expect(await demanderAmelioration(demande)).toEqual({ ok: true, id: "a1" });
    expect(m.update.mock.calls[0]![0]).toMatchObject({
      where: { id: "a1" },
      data: { etat: "repli", motif: "file_absente" },
    });
  });

  it("base du build : indisponible, rien d'écrit", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await demanderAmelioration(demande)).toEqual({ ok: false, motif: "indisponible" });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("échec de la base : indisponible, ne lève jamais", async () => {
    m.create.mockRejectedValue(new Error("boom"));
    expect(await demanderAmelioration(demande)).toEqual({ ok: false, motif: "indisponible" });
  });

  it("échec de la pose de tâche : la ligne passe en repli, la demande reste ok", async () => {
    m.add.mockRejectedValue(new Error("redis"));
    expect(await demanderAmelioration(demande)).toEqual({ ok: true, id: "a1" });
    expect(m.update.mock.calls[0]![0].data).toMatchObject({ etat: "repli", motif: "file_absente" });
  });
});

describe("lireEtatAmelioration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["DATABASE_URL"];
  });

  it("aucune ligne : aucune", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await lireEtatAmelioration("m1")).toEqual({
      etat: "aucune",
      motif: null,
      demandeLe: null,
    });
  });

  it("la dernière ligne de nature amélioration", async () => {
    const le = new Date("2026-12-06T10:00:00Z");
    const fin = new Date("2026-12-06T10:01:00Z");
    m.findFirst.mockResolvedValue({
      etat: "repli",
      motif: "file_absente",
      creeLe: le,
      termineLe: fin,
      constats: { presentation: ["vide"], zone: ["sens_change"] },
    });
    expect(await lireEtatAmelioration("m1")).toEqual({
      etat: "repli",
      motif: "file_absente",
      demandeLe: le,
      termineLe: fin,
      sectionsGardees: 2,
    });
    const arg = m.findFirst.mock.calls[0]![0];
    expect(arg.where).toEqual({ memberId: "m1", nature: "amelioration" });
    expect(arg.orderBy).toEqual({ creeLe: "desc" });
  });

  it("table absente (P2021) ou base du build : aucune", async () => {
    m.findFirst.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect((await lireEtatAmelioration("m1")).etat).toBe("aucune");
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await lireEtatAmelioration("m1")).etat).toBe("aucune");
  });
});

describe("libellés de l'écran d'attente", () => {
  it("mots pour mot, sans « erreur » ni « IA »", () => {
    expect(LIBELLE_ATTENTE).toBe(
      "Nous mettons en forme votre page. Cela prend en général moins d'une minute. Cette page se met à jour toute seule.",
    );
    expect(LIBELLE_PRET).toBe(
      "Voici votre page telle qu'elle sera publiée. Vous pouvez corriger une phrase, redemander une mise en forme, ou l'envoyer à Axion-IA.com.",
    );
    expect(LIBELLE_REPLI).toBe(
      "Votre page est prête, avec vos textes tels que vous les avez écrits. Vous pouvez les corriger ou l'envoyer à Axion-IA.com.",
    );
    for (const l of [LIBELLE_ATTENTE, LIBELLE_PRET, LIBELLE_REPLI]) {
      expect(l.replaceAll("Axion-IA.com", "")).not.toMatch(/erreur|\bIA\b/i);
    }
  });
});
