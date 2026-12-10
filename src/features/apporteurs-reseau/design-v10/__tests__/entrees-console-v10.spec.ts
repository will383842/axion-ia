import { afterEach, describe, expect, it } from "vitest";

import { entreesApporteursV10 } from "../entrees-console-v10";

const CLES = [
  "APPORTEUR_CONSOLE_V10_ENABLED",
  "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
  "APPORTEUR_RETOURS_ENABLED",
  "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
] as const;

afterEach(() => {
  for (const c of CLES) delete process.env[c];
});

describe("entreesApporteursV10 : ce que la barre reçoit", () => {
  it("interrupteur console absent : undefined (la barre d'avant, rien d'autre)", () => {
    process.env.APPORTEUR_PILOTAGE_CONSOLE_ENABLED = "true";
    process.env.APPORTEUR_RETOURS_ENABLED = "true";
    process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
    expect(entreesApporteursV10()).toBeUndefined();
  });
  it("console allumée, tout le reste absent : aucune entrée optionnelle", () => {
    process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
    expect(entreesApporteursV10()).toEqual({ pilotage: false, retours: false, challenges: false });
  });
  it("chaque entrée optionnelle suit son propre interrupteur, exactement « true »", () => {
    process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
    process.env.APPORTEUR_PILOTAGE_CONSOLE_ENABLED = "true";
    process.env.APPORTEUR_RETOURS_ENABLED = "TRUE";
    process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "1";
    expect(entreesApporteursV10()).toEqual({ pilotage: true, retours: false, challenges: false });
  });
  it("challenges allumés : l'entrée apparaît", () => {
    process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
    process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
    expect(entreesApporteursV10()?.challenges).toBe(true);
  });
});
