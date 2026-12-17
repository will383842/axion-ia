/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ admin: true, valider: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`redirect:${u}`);
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe-garde", () => ({
  exigerAdministrateur: async () => {
    if (!h.admin) throw new Error("forbidden");
    return { userId: "adm-1", role: "admin" };
  },
}));
vi.mock("@/server/seo-pilotage/suivi-corrections/valider", () => ({
  validerMotifGsc: (...a: unknown[]) => h.valider(...a),
}));

import { marquerValideeGsc } from "../pilotage-suivi-corrections";

function formulaire(motif: string): FormData {
  const f = new FormData();
  f.set("motif", motif);
  return f;
}

describe("marquerValideeGsc : geste réservé aux administrateurs", () => {
  beforeEach(() => {
    h.valider.mockReset().mockResolvedValue(2);
    h.admin = true;
  });
  it("un éditeur est refusé AVANT toute écriture", async () => {
    h.admin = false;
    await expect(marquerValideeGsc(formulaire("noindex"))).rejects.toThrow("forbidden");
    expect(h.valider).not.toHaveBeenCalled();
  });
  it("un administrateur valide le motif, puis est redirigé", async () => {
    await expect(marquerValideeGsc(formulaire("noindex"))).rejects.toThrow(
      /redirect:.*correction_validee/,
    );
    expect(h.valider).toHaveBeenCalledWith({}, "noindex");
  });
});
