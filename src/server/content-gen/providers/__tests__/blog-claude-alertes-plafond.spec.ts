/** Alertes Telegram 80 % / 100 % des plafonds Claude (jour, mois). Plafonds FACTICES injectés. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { creerFauxRedis } from "./faux-redis-cles";

const { envoi, fauxRedis } = vi.hoisted(() => ({
  envoi: vi.fn(async (..._a: unknown[]) => true),
  fauxRedis: { current: null as unknown },
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: envoi }));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: (...a: unknown[]) =>
      (fauxRedis.current as { set: (...x: unknown[]) => unknown }).set(...a),
    del: (...a: unknown[]) =>
      (fauxRedis.current as { del: (...x: unknown[]) => unknown }).del(...a),
  },
}));

import {
  __resetAlertesPlafondMemoire,
  evaluerAlertesPlafond,
} from "../blog-claude-alertes-plafond";

const J = 10;
const M = 100;
const t1 = new Date("2026-03-10T10:00:00Z");
const t2 = new Date("2026-03-11T10:00:00Z");
const t3 = new Date("2026-04-02T10:00:00Z");

const corps = (i: number) => (envoi.mock.calls[i]?.[0] as { body: string }).body;

describe("alertes plafond Claude", () => {
  beforeEach(() => {
    envoi.mockReset();
    envoi.mockResolvedValue(true);
    fauxRedis.current = creerFauxRedis();
    __resetAlertesPlafondMemoire();
  });

  it("un seul envoi par seuil et par période", async () => {
    const p = {
      cumulJourUsd: 8.5,
      plafondJourUsd: J,
      cumulMoisUsd: 1,
      plafondMoisUsd: M,
      maintenant: t1,
    };
    await evaluerAlertesPlafond(p);
    await evaluerAlertesPlafond(p);
    expect(envoi).toHaveBeenCalledTimes(1);
    expect(corps(0)).toContain("80 % du plafond Claude du jour");
  });

  it("80 % puis 100 % : deux messages distincts", async () => {
    await evaluerAlertesPlafond({
      cumulJourUsd: 8,
      plafondJourUsd: J,
      cumulMoisUsd: 0,
      plafondMoisUsd: M,
      maintenant: t1,
    });
    await evaluerAlertesPlafond({
      cumulJourUsd: 10.3,
      plafondJourUsd: J,
      cumulMoisUsd: 0,
      plafondMoisUsd: M,
      maintenant: t1,
    });
    expect(envoi).toHaveBeenCalledTimes(2);
    expect(corps(1)).toContain("plafond Claude du jour atteint");
    expect(corps(1)).toContain("reprend demain");
    expect(corps(1)).toContain("(10.00 $ / 10.00 $)");
  });

  it("jour et mois sont indépendants", async () => {
    await evaluerAlertesPlafond({
      cumulJourUsd: 10,
      plafondJourUsd: J,
      cumulMoisUsd: 100,
      plafondMoisUsd: M,
      maintenant: t1,
    });
    expect(envoi).toHaveBeenCalledTimes(2);
    expect(corps(1)).toContain("du mois atteint");
    expect(corps(1)).toContain("reprend le 1er");
  });

  it("un Telegram qui lève n'interrompt rien, et l'envoi peut être retenté", async () => {
    envoi.mockRejectedValueOnce(new Error("boom"));
    const p = {
      cumulJourUsd: 9,
      plafondJourUsd: J,
      cumulMoisUsd: 0,
      plafondMoisUsd: M,
      maintenant: t1,
    };
    await expect(evaluerAlertesPlafond(p)).resolves.toBeUndefined();
    await evaluerAlertesPlafond(p);
    expect(envoi).toHaveBeenCalledTimes(2);
  });

  it("Redis en panne : ni exception, ni doublon", async () => {
    (fauxRedis.current as { panne: boolean }).panne = true;
    const p = {
      cumulJourUsd: 9,
      plafondJourUsd: J,
      cumulMoisUsd: 0,
      plafondMoisUsd: M,
      maintenant: t1,
    };
    await expect(evaluerAlertesPlafond(p)).resolves.toBeUndefined();
    await evaluerAlertesPlafond(p);
    expect(envoi).toHaveBeenCalledTimes(1);
  });

  it("nouvelle période = nouvel envoi", async () => {
    const base = { plafondJourUsd: J, plafondMoisUsd: M };
    await evaluerAlertesPlafond({ ...base, cumulJourUsd: 9, cumulMoisUsd: 90, maintenant: t1 });
    expect(envoi).toHaveBeenCalledTimes(2);
    await evaluerAlertesPlafond({ ...base, cumulJourUsd: 9, cumulMoisUsd: 90, maintenant: t2 });
    expect(envoi).toHaveBeenCalledTimes(3); // nouveau jour, même mois
    await evaluerAlertesPlafond({ ...base, cumulJourUsd: 9, cumulMoisUsd: 90, maintenant: t3 });
    expect(envoi).toHaveBeenCalledTimes(5); // nouveau mois
  });
});
