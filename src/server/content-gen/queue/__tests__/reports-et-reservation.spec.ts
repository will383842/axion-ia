import { describe, it, expect, vi } from "vitest";
import {
  decisionReport,
  etalementReveilMinutes,
  ETALEMENT_MAX_MINUTES,
  REPORTS_MAX_DEFAUT,
  reportsDejaFaits,
  reportsMax,
  reserverPlafondJour,
  type PortReservationJour,
} from "../reports-et-reservation";

/** Port à mémoire : plusieurs jobs en parallèle partagent la même table de réservations. */
function portMemoire(depense: number | (() => Promise<number>)) {
  const table = new Map<string, number>();
  const port: PortReservationJour = {
    reserver: async (id, montant) => {
      table.set(id, montant);
      let somme = 0;
      for (const [k, v] of table) if (k !== id) somme += v;
      return somme;
    },
    liberer: async (id) => void table.delete(id),
    depenseDuJour: typeof depense === "number" ? async () => depense : depense,
  };
  return { port, table };
}

describe("R6 — réservation du plafond du jour", () => {
  it("cinq jobs simultanés ne dépassent plus le plafond ensemble", async () => {
    const { port } = portMemoire(0);
    const verdicts = [];
    for (let i = 0; i < 5; i++) verdicts.push(await reserverPlafondJour(port, `j${i}`, 3, 10));
    // 3 réservations de 3 = 9 ≤ 10 ; la 4e (12 > 10) et la 5e sont refusées.
    expect(verdicts.map((v) => v.reserve)).toEqual([true, true, true, false, false]);
  });

  it("un refus relâche sa propre réservation", async () => {
    const { port, table } = portMemoire(9);
    const v = await reserverPlafondJour(port, "j1", 3, 10);
    expect(v.reserve).toBe(false);
    expect(table.has("j1")).toBe(false);
  });

  it("réserver deux fois pour le même job (reprise) est idempotent", async () => {
    const { port } = portMemoire(0);
    expect((await reserverPlafondJour(port, "j1", 3, 5)).reserve).toBe(true);
    expect((await reserverPlafondJour(port, "j1", 3, 5)).reserve).toBe(true);
  });

  it("registre illisible : report, et la réservation est relâchée", async () => {
    const { port, table } = portMemoire(async () => Number.NaN);
    const v = await reserverPlafondJour(port, "j1", 3, 15);
    expect(v).toMatchObject({ reserve: false, motif: "registre_illisible" });
    expect(table.size).toBe(0);
  });

  it("Redis illisible : retombe sur la seule lecture du registre, comme avant", async () => {
    const port: PortReservationJour = {
      reserver: vi.fn().mockRejectedValue(new Error("redis")),
      liberer: vi.fn().mockResolvedValue(undefined),
      depenseDuJour: async () => 4,
    };
    expect((await reserverPlafondJour(port, "j1", 3, 15)).reserve).toBe(true);
    const plein: PortReservationJour = { ...port, depenseDuJour: async () => 15 };
    expect(await reserverPlafondJour(plein, "j1", 3, 15)).toMatchObject({
      reserve: false,
      motif: "plafond_atteint",
    });
  });
});

describe("R6 — reports bornés et étalés", () => {
  it("le réveil est étalé de façon déterministe sur la fenêtre", () => {
    const minutes = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const m = etalementReveilMinutes(`job-${i}`);
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeLessThan(ETALEMENT_MAX_MINUTES);
      expect(etalementReveilMinutes(`job-${i}`)).toBe(m);
      minutes.add(m);
    }
    expect(minutes.size).toBeGreaterThan(50);
  });

  it("le compteur de reports absent (job déjà en file) vaut 0", () => {
    expect(reportsDejaFaits({ contentGenJobId: "x" })).toBe(0);
    expect(reportsDejaFaits(null)).toBe(0);
    expect(reportsDejaFaits({ reports: -1 })).toBe(0);
    expect(reportsDejaFaits({ reports: 2 })).toBe(2);
  });

  it("report jusqu'au maximum, puis arrêt", () => {
    expect(decisionReport(0, 3)).toEqual({ reporter: true, reports: 1 });
    expect(decisionReport(2, 3)).toEqual({ reporter: true, reports: 3 });
    expect(decisionReport(3, 3)).toEqual({ reporter: false, reports: 3 });
  });

  it("le maximum est réglable mais borné", () => {
    expect(reportsMax({})).toBe(REPORTS_MAX_DEFAUT);
    expect(reportsMax({ CONTENT_GEN_REPORTS_MAX: "8" })).toBe(8);
    expect(reportsMax({ CONTENT_GEN_REPORTS_MAX: "0" })).toBe(REPORTS_MAX_DEFAUT);
    expect(reportsMax({ CONTENT_GEN_REPORTS_MAX: "x" })).toBe(REPORTS_MAX_DEFAUT);
  });
});
