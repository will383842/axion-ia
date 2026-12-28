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
        enrollment: {
          session: { formationId: "f-a", dateDebut: new Date(Date.UTC(2026, 8, 5)) },
        },
      }))
      .reverse(),
  );
}

/** Une réponse : formation, note, minute de réponse, année de la session. */
function reponse(formationId: string, noteGlobale: number, minute: number, annee = 2026) {
  return {
    id: `${formationId}-${minute}`,
    reponduAt: new Date(Date.UTC(2026, 8, 5, 15, minute)),
    noteGlobale,
    enrollment: { session: { formationId, dateDebut: new Date(Date.UTC(annee, 5, 1)) } },
  };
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

  it("les groupes sont ceux des fiches : la note d'une autre formation n'y entre pas", async () => {
    // La seule réponse de « f-b » arrive avant la cinquième de « f-a ».
    lire.mockResolvedValue([
      reponse("f-a", 5, 0),
      reponse("f-a", 5, 1),
      reponse("f-a", 5, 2),
      reponse("f-a", 5, 3),
      reponse("f-b", 1, 4),
      reponse("f-a", 5, 5),
    ]);
    const r = await getIndicateursPublics(2026);
    expect(r.tauxSatisfaction).toMatchObject({ tauxPct: 100, nb: 5, fiable: true });
  });

  it("cinq réponses réparties sur deux formations : aucune note", async () => {
    lire.mockResolvedValue([
      reponse("f-a", 5, 0),
      reponse("f-a", 5, 1),
      reponse("f-a", 5, 2),
      reponse("f-b", 4, 3),
      reponse("f-b", 4, 4),
    ]);
    const r = await getIndicateursPublics(2026);
    expect(r.tauxSatisfaction).toMatchObject({ nb: 0, fiable: false });
  });

  it("un groupe à cheval sur deux années n'est pas recomposé pour l'année", async () => {
    // La fiche publie {2025, 2026 × 4} : publier {2026 × 5} ici donnerait l'écart.
    lire.mockResolvedValue([
      reponse("f-a", 1, 0, 2025),
      ...[1, 2, 3, 4, 5].map((m) => reponse("f-a", 5, m)),
    ]);
    expect((await getIndicateursPublics(2026)).tauxSatisfaction).toMatchObject({
      nb: 0,
      fiable: false,
    });

    // Le groupe suivant, entièrement en 2026, est publié.
    lire.mockResolvedValue([
      reponse("f-a", 1, 0, 2025),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => reponse("f-a", m < 5 ? 5 : 4, m)),
    ]);
    expect((await getIndicateursPublics(2026)).tauxSatisfaction).toMatchObject({
      tauxPct: 80,
      nb: 5,
      fiable: true,
    });
  });

  it("la console garde toutes les réponses, avec les mêmes filtres hors année", async () => {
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
    // Seule l'année manque à la seconde, qui la lit après avoir formé les groupes.
    type Where = { enrollment: { session: Record<string, unknown> } };
    const wheres = lire.mock.calls.map((c) => (c[0] as { where: Where }).where);
    expect(wheres).toHaveLength(2);
    const { dateDebut, ...sessionConsole } = wheres[0]!.enrollment.session;
    expect(dateDebut).toBeDefined();
    expect(wheres[1]).toEqual({
      ...wheres[0],
      enrollment: { ...wheres[0]!.enrollment, session: sessionConsole },
    });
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
