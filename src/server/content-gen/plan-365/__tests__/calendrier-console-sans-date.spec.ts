// Les titres 2027 ont tous le même jour cible : ils sont « sans date », rythme allumé ou éteint.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobFindMany: vi.fn(),
  configs: new Map<string, unknown>(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: async () => [] },
    contentGenJob: { findMany: h.jobFindMany },
    contentGenConfig: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        h.configs.has(where.key) ? { value: h.configs.get(where.key) } : null,
    },
  },
}));
vi.mock("@/server/content-gen/plan-365/plan-complet", () => {
  const sujet = (n: number, id: string, prioritaire: boolean) => ({
    n,
    id,
    jourCible: "2026-12-01",
    question: `Question ${id}`,
    modele: "guide",
    ...(prioritaire ? { prioritaire: true } : {}),
  });
  return { PLAN_COMPLET: [sujet(1, "C1", true), sujet(2, "C2", true), sujet(3, "P1", false)] };
});

import { lireCalendrier, lireSansDate } from "@/features/console-contenus/calendrier-io";
import { CLE_PLAN_2027_REGLAGES } from "@/server/content-gen/plan-365/reglages-console";
import { CLE_INSTANTANE_DRAPEAUX_PLAN_2027 } from "@/server/content-gen/plan-365/instantane-drapeaux";
import { CLE_JOURS_DEPLACES_PLAN_365 } from "@/server/content-gen/plan-365/jours-deplaces";

const titresDu1er = async () =>
  (await lireCalendrier("2026-12-01", "2026-12-31")).flatMap((j) =>
    j.elements.map((e) => `${j.jour} ${e.titre}`),
  );

function rythme(console_: boolean, worker?: "true" | "false") {
  h.configs.set(CLE_PLAN_2027_REGLAGES, { allume: console_ });
  if (worker) {
    h.configs.set(CLE_INSTANTANE_DRAPEAUX_PLAN_2027, {
      ecritLe: new Date().toISOString(),
      drapeaux: { CONTENT_PLAN_365: worker },
    });
  }
}

describe("calendrier : les titres de la liste prioritaire sont sans date", () => {
  beforeEach(() => {
    h.configs.clear();
    h.jobFindMany.mockReset().mockResolvedValue([]);
  });

  it.each([
    ["console éteinte", () => rythme(false, "true")],
    ["coupe-circuit du worker", () => rythme(true, "false")],
  ])("%s : hors des jours, dans le groupe", async (_cas, regler) => {
    regler();
    expect(await titresDu1er()).toEqual(["2026-12-01 Question P1"]);
    expect((await lireSansDate()).map((e) => e.titre)).toEqual(["Question C1", "Question C2"]);
  });

  it("rythme allumé aussi : hors des jours, dans le groupe", async () => {
    rythme(true, "true");
    expect(await titresDu1er()).toEqual(["2026-12-01 Question P1"]);
    expect((await lireSansDate()).map((e) => e.titre)).toEqual(["Question C1", "Question C2"]);
  });

  it("une date déplacée à la main reste une date", async () => {
    h.configs.set(CLE_JOURS_DEPLACES_PLAN_365, { v: 1, jours: { C2: "2026-12-09" } });
    expect(await titresDu1er()).toContain("2026-12-09 Question C2");
    expect((await lireSansDate()).map((e) => e.titre)).toEqual(["Question C1"]);
  });
});
