/** Écran « Nouvelle campagne » : le coût maximal par contenu suit le réglage lu sur le worker. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ config: {} as Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: async (cle: string, defaut: unknown) => m.config[cle] ?? defaut,
}));

import {
  CLE_INSTANTANE_DRAPEAUX_PLAN_2027,
  INSTANTANE_VALIDITE_MS,
  construireInstantane,
} from "@/server/content-gen/plan-365/instantane-drapeaux";
import { OU_RETIRE_JAMAIS_PUBLIE } from "@/server/content-gen/publication/retrait-marque";
import { lireContexteNouvelle } from "../lire-nouvelle";

const MAINTENANT = new Date("2026-12-25T10:00:00Z");
const db = {
  contentGenJob: { groupBy: async () => [] },
  coverageCampaign: { aggregate: async () => ({ _sum: { dailyArticles: 0 } }) },
} as never;
const coutMax = async () => (await lireContexteNouvelle(MAINTENANT, db)).coutMaxParContenuUsd;
const instantane = (valeur: string | undefined, ageMs = 60_000) => {
  m.config[CLE_INSTANTANE_DRAPEAUX_PLAN_2027] = construireInstantane(
    { CONTENU_PLAFOND_VERIFICATION_V1: valeur },
    new Date(MAINTENANT.getTime() - ageMs),
  );
};

beforeEach(() => {
  m.config = {};
});

describe("lireContexteNouvelle : coût maximal par contenu", () => {
  it("réglage allumé sur le worker : 8 $ ; éteint : 3 $", async () => {
    instantane("true");
    expect(await coutMax()).toBe(8);
    instantane(undefined);
    expect(await coutMax()).toBe(3);
  });

  it("instantané absent ou trop vieux : 3 $, comme réglage éteint (limite documentée)", async () => {
    expect(await coutMax()).toBe(3);
    instantane("true", INSTANTANE_VALIDITE_MS + 60_000);
    expect(await coutMax()).toBe(3);
  });

  it("la valeur du site ne compte pas : seul le worker la porte", async () => {
    vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", "true");
    try {
      expect(await coutMax()).toBe(3);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("lireContexteNouvelle : villes déjà servies", () => {
  it("une ville dont les contenus ont été retirés n'est pas « sans article »", async () => {
    const groupBy = vi.fn(async (_a: { where: unknown }) => []);
    await lireContexteNouvelle(MAINTENANT, {
      ...(db as object),
      contentGenJob: { groupBy },
    } as never);
    expect(groupBy.mock.calls[0]![0].where).toMatchObject({
      OR: [{ status: { notIn: ["failed", "cancelled"] } }, OU_RETIRE_JAMAIS_PUBLIE],
    });
  });
});
