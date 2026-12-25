import { beforeEach, describe, expect, it, vi } from "vitest";

const { directMock } = vi.hoisted(() => ({ directMock: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: directMock }));

import { planAllumePourPublicationIo } from "../plan-365-io";
import { verifierPlanAllume } from "../publication-auto";

const ENV_ON = { CONTENT_PLAN_365: "true" };

describe("planAllumePourPublicationIo", () => {
  beforeEach(() => directMock.mockReset());

  it("tout allumé → vrai", async () => {
    directMock.mockResolvedValue({ allume: true });
    expect(await planAllumePourPublicationIo(ENV_ON)).toBe(true);
  });
  it("console éteinte → faux", async () => {
    directMock.mockResolvedValue({ allume: false });
    expect(await planAllumePourPublicationIo(ENV_ON)).toBe(false);
  });
  it("variable CONTENT_PLAN_365 éteinte → faux, console non lue", async () => {
    directMock.mockResolvedValue({ allume: true });
    expect(await planAllumePourPublicationIo({})).toBe(false);
    expect(directMock).not.toHaveBeenCalled();
  });
  it("lecture des réglages en échec → faux", async () => {
    const lire = () => Promise.reject(new Error("db"));
    expect(await planAllumePourPublicationIo(ENV_ON, lire)).toBe(false);
  });
});

describe("verifierPlanAllume", () => {
  it("éteint → refus plan_eteint ; allumé → autorisé", () => {
    expect(verifierPlanAllume(false)).toEqual({ autorise: false, refus: "plan_eteint" });
    expect(verifierPlanAllume(true).autorise).toBe(true);
  });
});
