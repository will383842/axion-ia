// IMP-22 : « Virement fait ? » — le serveur fait foi (montant égal au dû, rôle, SIREN).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  marquerVerse: vi.fn(async () => ({
    ok: true,
    numeros: ["AXI-APP-2026-0001"],
    totalCents: 50000,
  })),
  peut: true,
}));
vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", role: h.peut ? "super_admin" : "lecteur" } })),
}));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => h.peut }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("../facturation", () => ({ marquerVerse: h.marquerVerse }));
vi.mock("../paiement-telegram/console", () => ({ signalerPayeDepuisConsole: vi.fn() }));

import { marquerVerseAction } from "../actions-commissions";

const ID = "11111111-1111-4111-8111-111111111111";
function fd(o: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}
const base = { apporteurId: ID, confirmer: "oui", attenduCents: "50000", montantVire: "500,00" };

describe("marquerVerseAction (IMP-22)", () => {
  beforeEach(() => {
    h.marquerVerse.mockClear();
    h.peut = true;
  });
  it("transmet le montant attendu au serveur", async () => {
    const r = await marquerVerseAction({ etat: "initial" }, fd(base));
    expect(r.etat).toBe("ok");
    expect((h.marquerVerse.mock.calls as unknown[][])[0]![3]).toMatchObject({
      montantAttenduCents: 50000,
    });
  });
  it("refuse un montant viré différent du dû", async () => {
    const r = await marquerVerseAction({ etat: "initial" }, fd({ ...base, montantVire: "499,99" }));
    expect(r.etat).toBe("erreur");
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });
  it("refuse sans montant dû", async () => {
    const r = await marquerVerseAction({ etat: "initial" }, fd({ ...base, attenduCents: "" }));
    expect(r.etat).toBe("erreur");
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });
  it("refuse un rôle sans droit", async () => {
    h.peut = false;
    const r = await marquerVerseAction({ etat: "initial" }, fd(base));
    expect(r.etat).toBe("erreur");
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });
});
