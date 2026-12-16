import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, findUnique, upsert } = vi.hoisted(() => ({
  auth: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenConfig: { findUnique, upsert } } }));

import { marquerAlerteSeoAction } from "./marquer-alerte-seo";

const stock = {
  version: 1,
  fausses: 0,
  alertes: {
    a: {
      etat: "en_cours",
      premiereLe: "2026-12-16T00:00:00Z",
      derniereLe: "2026-12-16T00:00:00Z",
      renvois: 1,
    },
  },
};

describe("marquerAlerteSeoAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUnique.mockResolvedValue({ value: stock });
    upsert.mockResolvedValue({});
  });

  it("sans session : refusé, rien n'est écrit", async () => {
    auth.mockResolvedValue(null);
    expect(await marquerAlerteSeoAction("a", "fausse")).toMatchObject({ ok: false, status: 401 });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("rôle sans droit d'écriture : refusé", async () => {
    auth.mockResolvedValue({ user: { role: "lecteur-inconnu" } });
    expect(await marquerAlerteSeoAction("a", "fausse")).toMatchObject({ ok: false, status: 403 });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("admin : « fausse » écrit l'état et le compteur", async () => {
    auth.mockResolvedValue({ user: { role: "admin" } });
    const r = await marquerAlerteSeoAction("a", "fausse");
    expect(r).toMatchObject({ ok: true });
    const ecrit = upsert.mock.calls[0]![0].update.value;
    expect(ecrit.fausses).toBe(1);
    expect(ecrit.alertes.a.etat).toBe("fausse");
  });

  it("état inconnu ou alerte inconnue : refusé", async () => {
    auth.mockResolvedValue({ user: { role: "admin" } });
    expect(await marquerAlerteSeoAction("a", "bidon" as never)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(await marquerAlerteSeoAction("zzz", "vue")).toMatchObject({ ok: false, status: 404 });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("document d'états illisible ou de version inconnue : refusé, jamais écrasé", async () => {
    auth.mockResolvedValue({ user: { role: "admin" } });
    for (const value of [{ version: 2, fausses: 3, alertes: {} }, "texte"]) {
      findUnique.mockResolvedValue({ value });
      expect(await marquerAlerteSeoAction("a", "vue")).toMatchObject({ ok: false, status: 500 });
    }
    expect(upsert).not.toHaveBeenCalled();
  });
});
