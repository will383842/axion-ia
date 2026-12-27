/**
 * Synthèse annuelle PUBLIQUE (`/certification-qualiopi`) : même règle que la
 * fiche formation (ADR 0087), sans toucher au calcul de la console.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    questionnaire: { findMany: vi.fn() },
    evaluationAcquis: { findMany: vi.fn().mockResolvedValue([]) },
    enrollment: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: { get: vi.fn().mockResolvedValue(null), set: vi.fn(), del: vi.fn(), keys: vi.fn() },
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn().mockResolvedValue(80),
}));

import { prisma } from "@/lib/prisma";
import { getIndicateursPublics } from "./indicateurs-publics";
import { getIndicateurs } from "./service";

const lire = prisma.questionnaire.findMany as unknown as ReturnType<typeof vi.fn>;
const NOTES = [5, 4, 5, 4, 5, 1, 2, 3, 1, 2];

function repondre(n: number) {
  lire.mockResolvedValue(
    NOTES.slice(0, n)
      .map((noteGlobale, i) => ({
        id: `q-${i}`,
        reponduAt: new Date(Date.UTC(2026, 8, 5, 15, i)),
        noteGlobale,
      }))
      .reverse(),
  );
}

describe("getIndicateursPublics", () => {
  const urlInitiale = process.env["DATABASE_URL"];
  beforeEach(() => {
    lire.mockReset();
    process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/axion";
  });
  afterEach(() => {
    process.env["DATABASE_URL"] = urlInitiale;
  });

  it.each([0, 1, 4])(
    "%i réponse(s) : en cours de constitution, sans effectif inventé",
    async (n) => {
      repondre(n);
      const r = await getIndicateursPublics(2026);
      expect(r.tauxSatisfaction).toEqual({
        tauxPct: 0,
        nb: 0,
        fiable: false,
        libelle: "En cours de constitution",
      });
      expect(r.methodes.satisfaction).not.toMatch(/\d+ évaluation/);
      expect(r.methodes.satisfaction).toContain("groupes complets de 5 réponses");
    },
  );

  it.each([
    [5, 92, 5],
    [6, 92, 5],
    [9, 92, 5],
    [10, 64, 10],
  ])("%i réponses → %i %% sur %i", async (n, tauxPct, nb) => {
    repondre(n);
    const r = await getIndicateursPublics(2026);
    expect(r.tauxSatisfaction).toEqual({ tauxPct, nb, fiable: true, libelle: `${tauxPct} %` });
    expect(r.methodes.satisfaction).toContain(`(${nb} évaluations`);
  });

  it("la console garde toutes les réponses, avec les mêmes filtres", async () => {
    repondre(6);
    const console_ = await getIndicateurs(2026);
    expect(console_.tauxSatisfaction.nb).toBe(6);
    expect(console_.methodes.satisfaction).toContain("de tous les questionnaires");

    lire.mockClear();
    const publique = await getIndicateursPublics(2026);
    expect(publique.tauxReussite).toEqual(console_.tauxReussite);
    expect(publique.tauxCompletion).toEqual(console_.tauxCompletion);
    expect(publique.delaiAccesMoyen).toEqual(console_.delaiAccesMoyen);
    // Deux lectures (console, publique) : prédicats identiques, hors essai compris.
    const wheres = lire.mock.calls.map((c) => (c[0] as { where: unknown }).where);
    expect(wheres).toHaveLength(2);
    expect(wheres[1]).toEqual(wheres[0]);
    expect(JSON.stringify(wheres[1])).toContain('"estTestInterne":false');
  });

  it("au build (stub.invalid) : aucune requête, la méthode reste écrite", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await getIndicateursPublics(2026);
    expect(lire).not.toHaveBeenCalled();
    expect(r.tauxSatisfaction.fiable).toBe(false);
    expect(r.methodes.satisfaction).toContain("Période : du 01/01/2026 au 31/12/2026.");
  });

  it("la page publique lit cette synthèse, jamais celle de la console", () => {
    const page = readFileSync(
      join(process.cwd(), "src", "app", "[locale]", "certification-qualiopi", "page.tsx"),
      "utf8",
    );
    expect(page).toContain("getIndicateursPublics(");
    expect(page).not.toMatch(/getIndicateurs\(/);
  });
});
