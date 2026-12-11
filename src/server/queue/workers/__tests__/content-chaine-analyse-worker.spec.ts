// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  throw new Error("Prisma ne doit pas être chargé quand l'analyse est éteinte");
});

import { runChaineAnalyseJob } from "../content-chaine-analyse-worker";

afterEach(() => vi.unstubAllEnvs());

describe("worker de l'analyse hebdomadaire (C15)", () => {
  it("éteint par défaut : sort avant toute lecture de base", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
    expect(await runChaineAnalyseJob({ data: { tache: "chaine-analyse-hebdo" } })).toEqual({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
  });

  it("« 1 », « TRUE » ou « true » entouré d'espaces n'allument pas", async () => {
    for (const v of ["1", "TRUE", " true", "true "]) {
      vi.stubEnv("CONTENT_CHAINE_EDITORIALE", v);
      expect(await runChaineAnalyseJob({ data: { tache: "chaine-analyse-hebdo" } })).toEqual({
        issue: "saute",
        motif: "interrupteur_eteint",
      });
    }
  });

  it("une tâche inconnue est ignorée, jamais exécutée", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    expect(await runChaineAnalyseJob({ data: { tache: "autre-chose" } })).toEqual({
      issue: "ignoree",
    });
  });

  it("un build stub ne lit ni n'appelle rien", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://stub.invalid/axion");
    expect(await runChaineAnalyseJob({ data: { tache: "chaine-analyse-hebdo" } })).toEqual({
      issue: "saute",
      motif: "stub",
    });
  });
});
