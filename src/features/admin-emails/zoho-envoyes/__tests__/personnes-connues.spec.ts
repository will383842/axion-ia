import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => {
  const src = () => ({ findMany: vi.fn() });
  return {
    submission: src(),
    apporteurReseau: src(),
    clientContactAdresse: src(),
    jobApplication: src(),
    trainer: src(),
    presentationEntreprise: src(),
    client: src(),
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: d }));

import { empreintesConnues } from "../personnes-connues";

const H = (c: string) => c.repeat(64);

beforeEach(() => {
  for (const s of Object.values(d)) s.findMany.mockReset().mockResolvedValue([]);
});

describe("empreintesConnues", () => {
  it("chaque source reconnaît son empreinte", async () => {
    d.submission.findMany.mockResolvedValue([{ contactEmailHash: H("a") }]);
    d.apporteurReseau.findMany.mockResolvedValue([{ emailHash: H("b") }]);
    d.clientContactAdresse.findMany.mockResolvedValue([{ emailHash: H("c") }]);
    d.jobApplication.findMany.mockResolvedValue([{ emailHash: H("d") }]);
    d.trainer.findMany.mockResolvedValue([{ emailHash: H("e") }]);
    d.presentationEntreprise.findMany.mockResolvedValue([{ personneEmailHash: H("f") }]);
    const r = await empreintesConnues(["a", "b", "c", "d", "e", "f", "z"].map(H));
    expect([...r].sort()).toEqual(["a", "b", "c", "d", "e", "f"].map(H));
  });

  it("`Client.contactEmail` (en clair) est reconnu par ADRESSE", async () => {
    d.client.findMany.mockResolvedValue([{ contactEmail: "Camille@Exemple.fr" }]);
    const r = await empreintesConnues(
      [H("a"), H("b")],
      new Map([
        [H("a"), "camille@exemple.fr"],
        [H("b"), "autre@exemple.fr"],
      ]),
    );
    expect([...r]).toEqual([H("a")]);
  });

  it("les fiches supprimées sont exclues dans le `where` (Submission.deletedAt)", async () => {
    await empreintesConnues([H("a")]);
    expect(d.submission.findMany.mock.calls[0]![0].where).toMatchObject({ deletedAt: null });
  });

  it("liste vide : aucune requête", async () => {
    expect((await empreintesConnues([])).size).toBe(0);
    for (const s of Object.values(d)) expect(s.findMany).not.toHaveBeenCalled();
  });

  it("une source dont la table manque (P2021) est sautée, pas fatale", async () => {
    d.submission.findMany.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    d.apporteurReseau.findMany.mockResolvedValue([{ emailHash: H("b") }]);
    expect([...(await empreintesConnues([H("b")]))]).toEqual([H("b")]);
  });

  it("une autre erreur remonte", async () => {
    d.submission.findMany.mockRejectedValue(new Error("base coupée"));
    await expect(empreintesConnues([H("a")])).rejects.toThrow("base coupée");
  });
});
