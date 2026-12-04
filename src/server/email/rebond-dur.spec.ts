import { describe, it, expect, vi, beforeEach } from "vitest";

const { findFirst, create, findMany } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { emailLog: { findFirst, create, findMany } } }));

import { consignerRebondDur, adressesEnRebondDur, GABARIT_REBOND_CONSIGNE } from "./rebond-dur";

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
