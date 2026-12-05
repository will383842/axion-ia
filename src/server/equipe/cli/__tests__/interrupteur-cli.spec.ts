// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | null,
  ecrire: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    adminUser: {
      findUnique: async () => (h.role ? { id: "admin-1", role: h.role } : null),
    },
  },
}));
vi.mock("../../interrupteurs", async (orig) => {
  const m = await orig<typeof import("../../interrupteurs")>();
  return {
    ...m,
    ecrireInterrupteurEquipe: h.ecrire,
    lireInterrupteursEquipe: async (cles: readonly string[]) =>
      Object.fromEntries(cles.map((c) => [c, m.ETEINT])),
  };
});

import { lancer } from "../interrupteur";

const sortie: string[] = [];
const run = (...a: string[]) => lancer(a, (l) => sortie.push(l));

beforeEach(() => {
  h.role = "super_admin";
  h.ecrire.mockReset();
  sortie.length = 0;
});

describe("commande interrupteur", () => {
  it("sans --appliquer : aucune écriture", async () => {
    expect(await run("equipe.rappels", "allumer", "--par", "a@exemple.test")).toBe(0);
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("clé inconnue → sortie 1", async () => {
    expect(await run("equipe.autre", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(1);
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("--par d'un admin simple → sortie 1", async () => {
    h.role = "admin";
    expect(await run("equipe.rappels", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(
      1,
    );
    expect(h.ecrire).not.toHaveBeenCalled();
  });
  it("--par absent ou inconnu → sortie 1", async () => {
    expect(await run("equipe.rappels", "allumer", "--appliquer")).toBe(1);
    expect(sortie.join("\n")).toContain("--par");
    expect(sortie.join("\n")).not.toContain("Clé inconnue");
    sortie.length = 0;
    h.role = null;
    expect(await run("equipe.rappels", "allumer", "--par", "x@exemple.test", "--appliquer")).toBe(
      1,
    );
  });
  it("--appliquer : ecrireInterrupteurEquipe appelé une fois", async () => {
    expect(await run("equipe.rappels", "allumer", "--par", "a@exemple.test", "--appliquer")).toBe(
      0,
    );
    expect(h.ecrire).toHaveBeenCalledTimes(1);
    expect(h.ecrire).toHaveBeenCalledWith("equipe.rappels", true, "admin-1");
  });
  it("clé de page publique : rappel de revalidation", async () => {
    await run("equipe.contact_page", "allumer", "--par", "a@exemple.test", "--appliquer");
    expect(sortie.join("\n")).toContain("Pages à revalider : /fr/equipe et les fiches publiées");
  });
});
