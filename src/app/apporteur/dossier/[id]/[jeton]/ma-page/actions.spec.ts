/**
 * @vitest-environment node
 *
 * L'action « Ma page » : un dépôt de photo en échec n'affiche jamais « merci » ; Sentry ne reçoit aucune
 * donnée personnelle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ demander: vi.fn(), sentry: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: m.sentry }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua",
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({ demanderMaPage: m.demander }));

import { demanderMaPageAction } from "./actions";

const fd = () => {
  const f = new FormData();
  f.set("id", "d1");
  f.set("jeton", "jeton-secret");
  f.set("accord", "oui");
  return f;
};

beforeEach(() => vi.resetAllMocks());

describe("demanderMaPageAction", () => {
  it("dépôt de photo en échec : ok false, réponses gardées", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "echec", appliquee: true });
    const r = await demanderMaPageAction(fd());
    expect(r).toEqual({
      ok: false,
      message: "Votre photo n'a pas pu être enregistrée. Réessayez : vos réponses sont gardées.",
    });
  });
  it("fiche déjà publiée (photo non appliquée) : ok, signalé « déjà en ligne »", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "non-appliquee", appliquee: false });
    expect(await demanderMaPageAction(fd())).toEqual({ ok: true, dejaEnLigne: true });
  });
  it("fiche déjà publiée renvoyée sans photo : « déjà en ligne », pas de promesse de relecture", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "aucune", appliquee: false });
    expect(await demanderMaPageAction(fd())).toEqual({ ok: true, dejaEnLigne: true });
  });
  it("dépôt réussi : ok simple", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "deposee", appliquee: true });
    expect(await demanderMaPageAction(fd())).toEqual({ ok: true });
  });
  it("exception : Sentry ne reçoit qu'une erreur neutre", async () => {
    m.demander.mockRejectedValue(new Error("julie@example.fr jeton-secret"));
    const r = await demanderMaPageAction(fd());
    expect(r.ok).toBe(false);
    const [err] = m.sentry.mock.calls[0]!;
    expect((err as Error).message).toBe("apporteur-page-equipe : demande échouée");
    expect(JSON.stringify(m.sentry.mock.calls)).not.toMatch(/julie|jeton-secret/);
  });
});
