/**
 * @vitest-environment node
 *
 * Liens « confirmer » et « bloquer » du compte bancaire : un compteur d'essais injoignable invite à réessayer ;
 * tout autre refus garde la réponse neutre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ok: false,
  panne: false,
  consulter: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => null,
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/rate-limit", () => ({
  consulterRateLimit: h.consulter,
}));
vi.mock("@/features/apporteurs-reseau/changement-iban", () => ({
  confirmerDemande: async () => ({ ok: h.ok, message: "Ce lien n'est plus valable." }),
  sOpposerALaDemande: async () => ({ ok: h.ok, message: "Ce lien n'est plus valable." }),
}));

import { bloquerLienAction, confirmerLienAction } from "./actions";

beforeEach(() => {
  h.ok = false;
  h.panne = false;
  h.consulter.mockReset();
  h.consulter.mockImplementation(async () => ({ panne: h.panne, allowed: !h.panne }));
});

describe.each([
  ["confirmer", confirmerLienAction],
  ["bloquer", bloquerLienAction],
])("lien « %s »", (_nom, action) => {
  it("compteur en panne : réessayez", async () => {
    h.panne = true;
    expect(await action(new FormData())).toEqual({
      ok: false,
      reessayer: "Un souci technique. Réessayez dans un instant.",
    });
  });

  it("lien non valable (ou compteur plein) : réponse neutre, rien de plus", async () => {
    expect(await action(new FormData())).toEqual({ ok: false });
  });

  it("succès : le compteur n'est pas consulté", async () => {
    h.ok = true;
    expect(await action(new FormData())).toEqual({ ok: true });
    expect(h.consulter).not.toHaveBeenCalled();
  });
});
