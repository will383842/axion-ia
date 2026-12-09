import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const valider = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { sentinelle: true } }));
vi.mock("@/server/seo-pilotage/suivi-corrections/valider", () => ({
  validerMotifGsc: valider,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

import { marquerValideeGsc } from "../pilotage-suivi-corrections";

function formulaire(motif = "redirection"): FormData {
  const f = new FormData();
  f.set("motif", motif);
  return f;
}

describe("marquerValideeGsc : geste réservé aux administrateurs", () => {
  beforeEach(() => {
    auth.mockReset();
    valider.mockReset();
    valider.mockResolvedValue(2);
  });

  it("un éditeur est refusé AVANT toute lecture ou écriture", async () => {
    auth.mockResolvedValue({ user: { id: "u1", role: "editor" } });
    await expect(marquerValideeGsc(formulaire())).rejects.toThrow("forbidden");
    expect(valider).not.toHaveBeenCalled();
  });

  it("sans session : refusé, rien n'est lu", async () => {
    auth.mockResolvedValue(null);
    await expect(marquerValideeGsc(formulaire())).rejects.toThrow("unauthorized");
    expect(valider).not.toHaveBeenCalled();
  });

  it("un administrateur valide le motif demandé", async () => {
    auth.mockResolvedValue({ user: { id: "u2", role: "admin" } });
    await expect(marquerValideeGsc(formulaire())).rejects.toThrow(
      /REDIRECT:.*resultat=correction_validee/,
    );
    expect(valider).toHaveBeenCalledWith({ sentinelle: true }, "redirection");
  });
});
