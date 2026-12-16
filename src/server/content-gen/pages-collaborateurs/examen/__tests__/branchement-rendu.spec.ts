import { describe, expect, it, vi } from "vitest";

const rendre = vi.hoisted(() =>
  vi.fn(async () => ({ html: "<html></html>", url: "https://x/fr/equipe/a" })),
);
vi.mock("../rendu-page", () => ({ rendrePagePublique: rendre }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { depsExamenParDefaut } from "../examiner";

describe("G3 : le contrôle du rendu est branché en production", () => {
  it("les dépendances par défaut de l'examen lisent le rendu de la page", async () => {
    const d = depsExamenParDefaut();
    expect(typeof d.htmlRendu).toBe("function");
    await d.htmlRendu?.("m1");
    expect(rendre).toHaveBeenCalledWith("m1");
  });
});
