import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<unknown>>(),
  executer: vi.fn(async (..._a: unknown[]) => "import_fait"),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("@/auth", () => ({ auth: () => m.auth() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1 })),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/server/seo-pilotage/import-gsc/executer", () => ({
  executerImport: m.executer,
}));

import { importerExportGsc } from "../pilotage-import-gsc";

const session = (role: string) =>
  m.auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role } });
const formulaire = () => {
  const f = new FormData();
  f.set("fichier", new File(["a,b\n"], "a.csv", { type: "text/csv" }));
  return f;
};

describe("action importerExportGsc", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["reader", "editor"])("rôle %s refusé, rien n'est lu ni écrit", async (role) => {
    session(role);
    await expect(importerExportGsc(formulaire())).rejects.toThrow(/forbidden/);
    expect(m.executer).not.toHaveBeenCalled();
  });

  it("sans session : refusé", async () => {
    m.auth.mockResolvedValue(null);
    await expect(importerExportGsc(formulaire())).rejects.toThrow("unauthorized");
    expect(m.executer).not.toHaveBeenCalled();
  });

  it.each(["admin", "super_admin"])(
    "rôle %s accepté : redirection avec le résultat",
    async (role) => {
      session(role);
      await expect(importerExportGsc(formulaire())).rejects.toThrow(
        /REDIRECT:.*onglet=google&resultat=import_fait/,
      );
      expect(m.executer).toHaveBeenCalledTimes(1);
    },
  );

  it("une panne se rend « indisponible », jamais une erreur", async () => {
    session("admin");
    m.executer.mockRejectedValueOnce(new Error("boom"));
    await expect(importerExportGsc(formulaire())).rejects.toThrow(/resultat=import_indisponible/);
  });
});
