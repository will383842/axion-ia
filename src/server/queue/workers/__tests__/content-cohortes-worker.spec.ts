// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  throw new Error("Prisma ne doit pas être chargé quand les cohortes sont éteintes");
});

import { runContentCohortesJob } from "../content-cohortes-worker";

afterEach(() => vi.unstubAllEnvs());

describe("worker des cohortes de la porte qualité", () => {
  it("éteint par défaut : sort avant toute lecture de base", async () => {
    vi.stubEnv("CONTENT_PORTE_COHORTES", "");
    vi.stubEnv("CONTENT_PORTE_QUALITE", "");
    expect(await runContentCohortesJob({ data: {} })).toEqual({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
  });

  it("« 1 » ou « TRUE » n'allument pas", async () => {
    for (const v of ["1", "TRUE", "true "]) {
      vi.stubEnv("CONTENT_PORTE_COHORTES", v);
      vi.stubEnv("CONTENT_PORTE_QUALITE", v);
      expect(await runContentCohortesJob({ data: {} })).toEqual({
        issue: "saute",
        motif: "interrupteur_eteint",
      });
    }
  });

  it("CONTENT_PORTE_QUALITE seul n'allume pas les cohortes", async () => {
    vi.stubEnv("CONTENT_PORTE_COHORTES", "");
    vi.stubEnv("CONTENT_PORTE_QUALITE", "true");
    expect(await runContentCohortesJob({ data: {} })).toEqual({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
  });

  it("sous l'URL stub du build : rien ne part", async () => {
    vi.stubEnv("CONTENT_PORTE_COHORTES", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await runContentCohortesJob({ data: {} })).toEqual({
      issue: "saute",
      motif: "stub",
    });
  });
});
