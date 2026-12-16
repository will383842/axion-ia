import { describe, expect, it, vi } from "vitest";
import { slugSujetDejaPris } from "../sujet-deja-publie";

describe("slugSujetDejaPris", () => {
  it("rend le slug du titre quand il est déjà pris", async () => {
    const pris = vi.fn(async (s: string) => s === "formation-ia-dirigeants-pme");
    expect(await slugSujetDejaPris({ title: "Formation IA dirigeants PME" }, undefined, pris)).toBe(
      "formation-ia-dirigeants-pme",
    );
  });

  it("regarde aussi le mot-clé principal", async () => {
    const pris = async (s: string) => s === "audit-ia";
    expect(await slugSujetDejaPris({ title: "Un titre neuf" }, "Audit IA", pris)).toBe("audit-ia");
  });

  it("rend null quand rien n'est pris", async () => {
    expect(
      await slugSujetDejaPris({ title: "Sujet neuf" }, "mot clé neuf", async () => false),
    ).toBe(null);
  });

  it("ne bloque jamais une régénération en place", async () => {
    const pris = vi.fn(async () => true);
    expect(await slugSujetDejaPris({ title: "X", refreshArticleId: "abc" }, "x", pris)).toBe(null);
    expect(pris).not.toHaveBeenCalled();
  });

  it("ignore les sources vides", async () => {
    const pris = vi.fn(async () => true);
    expect(await slugSujetDejaPris({ title: "  " }, undefined, pris)).toBe(null);
    expect(pris).not.toHaveBeenCalled();
  });
});
