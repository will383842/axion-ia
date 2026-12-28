import { describe, it, expect, vi, beforeEach } from "vitest";

const { findFirst, create, findMany } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  findMany: vi.fn(),
}));
const { updateMany } = vi.hoisted(() => ({ updateMany: vi.fn() }));
const { alertesLues, alerteMaj } = vi.hoisted(() => ({ alertesLues: vi.fn(), alerteMaj: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst, create, findMany, updateMany },
    alerteSysteme: { findMany: alertesLues, update: alerteMaj },
    // Aucun e-mail écrit à la main ici (`rebond-email-manuel.spec.ts` les couvre).
    emailManuel: {
      findFirst: async () => null,
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
  },
}));

import {
  consignerRebondDur,
  adressesEnRebondDur,
  leverBlocageAdresse,
  rebondDurDepuis,
  GABARIT_REBOND_CONSIGNE,
} from "./rebond-dur";

beforeEach(() => vi.clearAllMocks());

describe("consignerRebondDur", () => {
  it("écrit la ligne « bounced / hard » que lit verdictAvantEnvoi", async () => {
    findFirst.mockResolvedValue(null);
    const quand = new Date("2026-12-03T09:00:12Z");
    await consignerRebondDur({
      destinataire: "a@mort.fr",
      motif: "Host not found",
      survenuLe: quand,
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        template: GABARIT_REBOND_CONSIGNE,
        recipient: "a@mort.fr",
        status: "bounced",
        bounceType: "hard",
        bouncedAt: quand,
      }),
    });
  });
  it("est idempotent : rien de plus si l'adresse est déjà bloquée", async () => {
    findFirst.mockResolvedValue({ id: "x" });
    await consignerRebondDur({ destinataire: "a@mort.fr", motif: null, survenuLe: new Date() });
    expect(create).not.toHaveBeenCalled();
  });
});

describe("adressesEnRebondDur", () => {
  it("rend les adresses en erreur, en minuscules", async () => {
    findMany.mockResolvedValue([{ recipient: "A@Mort.fr" }]);
    const s = await adressesEnRebondDur(["A@mort.fr", null, "ok@vivant.fr", "a@mort.fr"]);
    expect(s.has("a@mort.fr")).toBe(true);
    expect(s.has("ok@vivant.fr")).toBe(false);
    expect(findMany.mock.calls[0]![0].where.recipient.in).toEqual(["a@mort.fr", "ok@vivant.fr"]);
  });
  it("rend un ensemble vide si la base est muette", async () => {
    findMany.mockRejectedValue(new Error("down"));
    expect((await adressesEnRebondDur(["a@mort.fr"])).size).toBe(0);
  });
  it("ne lit rien sans adresse", async () => {
    expect((await adressesEnRebondDur([null, ""])).size).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("défaut 1a — jamais le domaine d'envoi", () => {
  it("ne consigne rien pour contact@axion-ia.com (alerte seule)", async () => {
    const r = await consignerRebondDur({
      destinataire: "contact@axion-ia.com",
      motif: "550 5.1.1 User unknown",
      survenuLe: new Date(),
    });
    expect(r).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });
  it("ne retient pas, au départ, une adresse du domaine d'envoi", async () => {
    findFirst.mockResolvedValue({ bouncedAt: new Date() });
    expect(await rebondDurDepuis("contact@axion-ia.com")).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });
  it("pas de pastille ni de lecture pour le domaine d'envoi", async () => {
    expect((await adressesEnRebondDur(["contact@axion-ia.com"])).size).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("défaut 1c — une ligne non rattachée seulement si l'adresse est inexistante", () => {
  it("rejet de politique 5.7.x : rien consigné", async () => {
    findFirst.mockResolvedValue(null);
    const r = await consignerRebondDur({
      destinataire: "ok@exemple.fr",
      motif: "550 5.7.1 rejected for policy reasons",
      survenuLe: new Date(),
    });
    expect(r).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });
  it("motif absent : rien consigné", async () => {
    findFirst.mockResolvedValue(null);
    expect(
      await consignerRebondDur({
        destinataire: "ok@exemple.fr",
        motif: null,
        survenuLe: new Date(),
      }),
    ).toBe(false);
  });
});

describe("défaut 4 — mêmes lignes à l'enfilage et au départ", () => {
  it("une ligne « hard » sans date retient aussi au départ", async () => {
    findFirst.mockResolvedValue({ bouncedAt: null });
    expect(await rebondDurDepuis("a@mort.fr")).toBeInstanceOf(Date);
    expect(findFirst.mock.calls[0]![0].where).toEqual({
      recipient: "a@mort.fr",
      status: "bounced",
      bounceType: "hard",
    });
  });
});

describe("défaut 1b — lever le blocage", () => {
  it("passe les lignes hard à hard_leve avec la trace de qui et quand, sans rien supprimer", async () => {
    updateMany.mockResolvedValue({ count: 2 });
    const n = await leverBlocageAdresse({
      adresse: "ok@exemple.fr",
      parUserId: "u-1",
      le: new Date("2026-12-04T10:00:00Z"),
    });
    expect(n).toBe(2);
    expect(updateMany).toHaveBeenCalledWith({
      where: { recipient: "ok@exemple.fr", status: "bounced", bounceType: "hard" },
      data: {
        bounceType: "hard_leve",
        error: "Blocage levé par u-1 le 2026-12-04T10:00:00.000Z",
      },
    });
  });
});

describe("lever le blocage ferme l'alerte de rebond de cette adresse", () => {
  const alerte = { id: "al", message: "Refusé.", metadata: { a: 1 } };

  it("ferme, date le message (un nouveau rebond doit pouvoir rouvrir) et écrit le motif", async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findFirst.mockResolvedValue(null);
    alertesLues.mockResolvedValue([alerte]);
    await leverBlocageAdresse({ adresse: "a@mort.fr", parUserId: "u" });
    expect(alertesLues.mock.calls[0]![0].where).toMatchObject({
      code: "email_rebond_dur",
      resolue: false,
      cibleId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    const { data } = alerteMaj.mock.calls[0]![0];
    expect(data.resolue).toBe(true);
    expect(data.message).toMatch(/^Refusé\. Blocage levé le /);
    expect(data.metadata).toMatchObject({ a: 1, motifResolution: expect.any(String) });
  });

  it("aucune ligne levée, ou nouveau rebond arrivé entre-temps : l'alerte reste", async () => {
    alertesLues.mockResolvedValue([alerte]);
    updateMany.mockResolvedValue({ count: 0 });
    await leverBlocageAdresse({ adresse: "a@mort.fr", parUserId: "u" });
    updateMany.mockResolvedValue({ count: 1 });
    findFirst.mockResolvedValue({ bouncedAt: new Date() });
    await leverBlocageAdresse({ adresse: "a@mort.fr", parUserId: "u" });
    expect(alerteMaj).not.toHaveBeenCalled();
  });

  it("date aussi les alertes déjà résolues de l'adresse, sans toucher leur fermeture", async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findFirst.mockResolvedValue(null);
    alertesLues.mockImplementation(async (a: { where: { resolue: boolean } }) =>
      a.where.resolue ? [{ id: "vieille", message: "Refusé." }] : [],
    );
    await leverBlocageAdresse({ adresse: "a@mort.fr", parUserId: "u" });
    const { where, data } = alerteMaj.mock.calls[0]![0];
    expect(where).toMatchObject({ id: "vieille" });
    expect(Object.keys(data)).toEqual(["message"]);
    expect(data.message).toMatch(/^Refusé\. Blocage levé le /);
  });

  it("alerte fermée à la main au même instant : la levée continue", async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findFirst.mockResolvedValue(null);
    alertesLues.mockImplementation(async (a: { where: { resolue: boolean } }) =>
      a.where.resolue ? [{ id: "al", message: "Refusé." }] : [alerte],
    );
    alerteMaj.mockRejectedValueOnce(Object.assign(new Error("absente"), { code: "P2025" }));
    await leverBlocageAdresse({ adresse: "a@mort.fr", parUserId: "u" });
    expect(alerteMaj.mock.calls[0]![0].where).toEqual({ id: "al", resolue: false });
    expect(alerteMaj).toHaveBeenCalledTimes(2);
  });

  it("alerte illisible : la levée réussit quand même", async () => {
    updateMany.mockResolvedValue({ count: 2 });
    findFirst.mockResolvedValue(null);
    alertesLues.mockRejectedValue(new Error("base"));
    expect(await leverBlocageAdresse({ adresse: "a@mort.fr", parUserId: "u" })).toBe(2);
  });
});
