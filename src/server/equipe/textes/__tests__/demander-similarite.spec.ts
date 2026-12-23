/**
 * @vitest-environment node
 *
 * [DUP-1b] Demander le calcul de similarité d'une page : ligne `nature: "similarite"` + tâche `similarite`.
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
  CLES_EQUIPE: { redactionAuto: "equipe.redaction_auto", antiDoublon: "equipe.anti_doublon" },
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/server/queue/queues", () => ({
  get equipeTextesQueue() {
    return m.file.current;
  },
}));

import { demanderSimilarite } from "../demander";

beforeEach(() => {
  vi.clearAllMocks();
  m.file.current = { add: m.add };
  m.actif.mockResolvedValue(true);
  m.findFirst.mockResolvedValue(null);
  m.create.mockResolvedValue({ id: "s1" });
  m.add.mockResolvedValue({});
  delete process.env["DATABASE_URL"];
});

describe("demanderSimilarite", () => {
  it("interrupteur equipe.anti_doublon éteint : rien d'écrit", async () => {
    m.actif.mockResolvedValue(false);
    expect(await demanderSimilarite("m1", "console_texte")).toEqual({ ok: false, motif: "eteint" });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.add).not.toHaveBeenCalled();
  });

  it("allumé : une ligne `similarite` en attente et une tâche `similarite`", async () => {
    expect(await demanderSimilarite("m1", "console_texte")).toEqual({ ok: true, id: "s1" });
    expect(m.create.mock.calls[0]![0].data).toMatchObject({
      memberId: "m1",
      nature: "similarite",
      etat: "en_attente",
      origineDemande: "console_texte",
    });
    expect(m.add).toHaveBeenCalledWith(
      "similarite",
      { tache: "similarite", ameliorationId: "s1" },
      { jobId: "equipe-textes-s1" },
    );
  });

  it("une demande déjà en attente : aucune seconde ligne", async () => {
    m.findFirst.mockResolvedValue({ id: "s0" });
    expect(await demanderSimilarite("m1", "apercu_valide")).toEqual({
      ok: false,
      motif: "deja_en_cours",
    });
    expect(m.findFirst.mock.calls[0]![0].where).toMatchObject({
      nature: "similarite",
      etat: "en_attente",
    });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("file absente : la ligne passe en repli", async () => {
    m.file.current = null;
    expect(await demanderSimilarite("m1", "apercu_valide")).toEqual({ ok: true, id: "s1" });
    expect(m.update.mock.calls[0]![0].data).toMatchObject({ etat: "repli", motif: "file_absente" });
  });

  it("ne lève jamais : une panne de base rend « indisponible »", async () => {
    m.create.mockRejectedValue(new Error("panne"));
    expect(await demanderSimilarite("m1", "console_texte")).toEqual({
      ok: false,
      motif: "indisponible",
    });
  });

  it("base stub : indisponible, rien d'écrit", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await demanderSimilarite("m1", "console_texte")).toEqual({
      ok: false,
      motif: "indisponible",
    });
    expect(m.create).not.toHaveBeenCalled();
  });
});
