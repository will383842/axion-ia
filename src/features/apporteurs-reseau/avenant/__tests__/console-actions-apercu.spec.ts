import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  apercu: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: vi.fn(async () => etat.session) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../console", () => ({ apercuAvenant: (...a: unknown[]) => etat.apercu(...a) }));

import { apercuAvenantAction } from "../console-actions";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
beforeEach(() => {
  vi.clearAllMocks();
  etat.session = null;
  etat.apercu.mockResolvedValue({ ok: true, geste: "proposer", email: null, lignes: [] });
});

describe("apercuAvenantAction", () => {
  it("sans session ou sans le droit : refusé, rien n'est rendu", async () => {
    expect(await apercuAvenantAction({ apporteurId: ID, geste: "proposer" })).toMatchObject({
      ok: false,
    });
    etat.session = { user: { id: "U", role: "reader" } };
    expect(await apercuAvenantAction({ apporteurId: ID, geste: "proposer" })).toMatchObject({
      ok: false,
      message: "Réservé aux administrateurs.",
    });
    expect(etat.apercu).not.toHaveBeenCalled();
  });

  it("administrateur : UUID et geste validés, puis aperçu", async () => {
    etat.session = { user: { id: "U", role: "super_admin" } };
    expect(await apercuAvenantAction({ apporteurId: "x", geste: "proposer" })).toMatchObject({
      ok: false,
    });
    expect(
      await apercuAvenantAction({ apporteurId: ID, geste: "autre" as unknown as "proposer" }),
    ).toMatchObject({ ok: false });
    expect(await apercuAvenantAction({ apporteurId: ID, geste: "retirer" })).toMatchObject({
      ok: true,
    });
    expect(etat.apercu).toHaveBeenCalledWith(ID, "retirer");
  });
});
