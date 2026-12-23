import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ auth: vi.fn(), noter: vi.fn() }));
vi.mock("@/auth", () => ({ auth: () => h.auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../appels-relance", () => ({ noterAppel: (...a: unknown[]) => h.noter(...a) }));

import { noterAppelAction } from "../appels-relance-actions";

const ENTREE = {
  apporteurId: "11111111-1111-4111-8111-111111111111",
  joint: true,
  decision: "rappeler" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.noter.mockResolvedValue({ ok: true, message: "Appel noté." });
});

describe("noterAppelAction : les droits sont vérifiés côté serveur", () => {
  it("sans session : refus, rien n'est écrit", async () => {
    h.auth.mockResolvedValue(null);
    expect((await noterAppelAction(ENTREE)).ok).toBe(false);
    expect(h.noter).not.toHaveBeenCalled();
  });
  it("rôle sans droit : refus", async () => {
    h.auth.mockResolvedValue({ user: { id: "u", role: "editor" } });
    expect((await noterAppelAction(ENTREE)).ok).toBe(false);
    expect(h.noter).not.toHaveBeenCalled();
  });
  it("rôle habilité : l'appel est noté", async () => {
    h.auth.mockResolvedValue({ user: { id: "u", role: "super_admin", name: "A" } });
    expect((await noterAppelAction(ENTREE)).ok).toBe(true);
    expect(h.noter).toHaveBeenCalledTimes(1);
  });
});
