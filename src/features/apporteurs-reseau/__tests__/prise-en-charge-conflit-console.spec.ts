// Conflit de sérialisation à la prise en charge console : message de réessai, jamais Sentry.
import * as Sentry from "@sentry/nextjs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "ADMIN", role: "admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => p }));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurVerification: { findMany: async () => [] } },
}));
vi.mock("../prise-en-charge-societe", async () => {
  const { ConflitSerialisationError } = await import("../serialisation");
  return {
    prendreEnCharge: vi.fn(async () => {
      throw new ConflitSerialisationError();
    }),
    noterRendezVousAnnulePriseEnCharge: vi.fn(),
    noterRendezVousPrisPriseEnCharge: vi.fn(),
    noterRendezVousTenuPriseEnCharge: vi.fn(),
  };
});

import { prendreEnChargeAction } from "../actions-prise-en-charge-societe";
import { MESSAGE_CONFLIT_SERIALISATION } from "../serialisation";

describe("prendreEnChargeAction : conflit de sérialisation", () => {
  it("renvoie le message de réessai, sans Sentry", async () => {
    const fd = new FormData();
    fd.set("siren", "123456782");
    const r = await prendreEnChargeAction({ etat: "initial" } as never, fd);
    expect(r).toEqual({ etat: "erreur", message: MESSAGE_CONFLIT_SERIALISATION });
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });
});
