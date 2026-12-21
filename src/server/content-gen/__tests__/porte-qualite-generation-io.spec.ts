import { beforeEach, describe, expect, it, vi } from "vitest";

const updateMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { updateMany: (a: unknown) => updateMany(a) } },
}));

import {
  codePorteControleGeneration,
  purgerMessagePorteObsolete,
} from "../porte-qualite-generation-io";

beforeEach(() => {
  vi.clearAllMocks();
  updateMany.mockResolvedValue({ count: 1 });
});

describe("codePorteControleGeneration", () => {
  it("barrière porte-qualite : porte_controle_generation:<ids>", () => {
    expect(
      codePorteControleGeneration([
        { code: "soft-404", libelle: "x" },
        { code: "porte-qualite", libelle: "y", detail: { ids: ["B07", "B11"] } },
      ]),
    ).toBe("porte_controle_generation:B07,B11");
  });
  it("sans barrière porte-qualite : null", () => {
    expect(codePorteControleGeneration([])).toBeNull();
    expect(codePorteControleGeneration([{ code: "soft-404", libelle: "x" }])).toBeNull();
  });
  it("détail illisible : null plutôt qu'un code vide", () => {
    expect(codePorteControleGeneration([{ code: "porte-qualite", libelle: "y" }])).toBeNull();
  });
});

describe("purgerMessagePorteObsolete", () => {
  it("drapeau éteint : aucune écriture", async () => {
    await purgerMessagePorteObsolete("job-1", {});
    expect(updateMany).not.toHaveBeenCalled();
  });
  it("ne remet à null que les messages porte_ de CE job", async () => {
    await purgerMessagePorteObsolete("job-1", { CONTENT_PORTE_QUALITE: "true" });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "job-1", errorMessage: { startsWith: "porte_" } },
      data: { errorMessage: null },
    });
  });
  it("jamais bloquant", async () => {
    updateMany.mockRejectedValue(new Error("base"));
    await expect(
      purgerMessagePorteObsolete("job-1", { CONTENT_PORTE_QUALITE: "true" }),
    ).resolves.toBeUndefined();
  });
});
