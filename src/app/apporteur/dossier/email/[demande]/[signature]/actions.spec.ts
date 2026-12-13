/**
 * @vitest-environment node
 *
 * Lot 3 du changement d'e-mail : les deux actions des liens rendent `{ ok }` SEUL (jamais de raison), et passent
 * au cœur la demande, la signature et l'IP, sans rien d'autre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ confirmer: vi.fn(), opposer: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua",
}));
vi.mock("@/features/apporteurs-reseau/changement-email", () => ({
  confirmerChangementEmail: (...a: unknown[]) => h.confirmer(...a),
  opposerChangementEmail: (...a: unknown[]) => h.opposer(...a),
}));

import { confirmerLienEmailAction, opposerLienEmailAction } from "./actions";

const fd = (demande: string, signature: string) => {
  const f = new FormData();
  f.set("demande", demande);
  f.set("signature", signature);
  return f;
};

beforeEach(() => vi.clearAllMocks());

describe("actions des liens de l'e-mail d'adresse", () => {
  it("succès : { ok: true } et le cœur reçoit demande, signature, IP", async () => {
    h.confirmer.mockResolvedValue({ ok: true });
    expect(await confirmerLienEmailAction(fd("d", "s"))).toEqual({ ok: true });
    expect(h.confirmer).toHaveBeenCalledWith({
      demandeId: "d",
      signature: "s",
      ip: "203.0.113.9",
      userAgent: "ua",
    });
  });

  it.each([
    ["confirmer", confirmerLienEmailAction, () => h.confirmer],
    ["opposer", opposerLienEmailAction, () => h.opposer],
  ])(
    "%s : tout refus du cœur (rejoué, expiré, mal signé) = { ok: false } seul",
    async (_n, action, mock) => {
      mock().mockResolvedValue({ ok: false, message: "Ce lien n'est plus valable." });
      expect(await action(fd("d", "s"))).toEqual({ ok: false });
    },
  );

  it("opposer : le message de vérification du cœur est transmis tel quel ; sans message, { ok: true } seul", async () => {
    h.opposer.mockResolvedValue({ ok: true, message: "C'est noté. Nous allons vous appeler." });
    expect(await opposerLienEmailAction(fd("d", "s"))).toEqual({
      ok: true,
      message: "C'est noté. Nous allons vous appeler.",
    });
    h.opposer.mockResolvedValue({ ok: true });
    expect(await opposerLienEmailAction(fd("d", "s"))).toEqual({ ok: true });
  });

  it("valeurs démesurées coupées à 200 caractères", async () => {
    h.opposer.mockResolvedValue({ ok: true });
    await opposerLienEmailAction(fd("d".repeat(500), "s".repeat(500)));
    const a = h.opposer.mock.calls[0]?.[0] as { demandeId: string; signature: string };
    expect(a.demandeId).toHaveLength(200);
    expect(a.signature).toHaveLength(200);
  });
});
