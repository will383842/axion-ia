import { describe, expect, it } from "vitest";

import { SYSTEM_PROMPT_BASE, tailleLectoratActualite } from "../blog-from-rss";

describe("consigne des actualités : lectorat des petites structures", () => {
  it("vise les TPE et les PME", () => {
    expect(SYSTEM_PROMPT_BASE).toContain("TPE et les PME");
  });

  it("écarte les ETI et les grands groupes des lecteurs", () => {
    expect(SYSTEM_PROMPT_BASE).toContain(
      "Tu n'écris pas pour les ETI ni pour les grands groupes : ne les cite pas comme lecteurs, et n'écris jamais qu'on ne s'en occupe pas.",
    );
  });

  it("ne vise plus les entreprises de toutes tailles", () => {
    expect(SYSTEM_PROMPT_BASE).not.toContain("toutes tailles");
  });
});

describe("taille du lectorat d'une actualité", () => {
  it.each(["TPE", "PME"])("garde %s", (taille) => {
    expect(tailleLectoratActualite(taille)).toBe(taille);
  });

  it.each(["ETI", "GRANDE_ENTREPRISE", "INCONNUE", "", undefined])(
    "remplace %s par « entreprise »",
    (taille) => {
      expect(tailleLectoratActualite(taille)).toBe("entreprise");
    },
  );
});
