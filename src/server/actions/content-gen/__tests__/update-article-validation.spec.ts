/** updateArticle : le schéma Zod passe AVANT les tests de longueur (entrée mal formée = refus, pas exception). */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../_auth", () => ({
  requireAdmin: () => Promise.resolve({ userId: "u1", role: "admin" }),
  requireAdminWriteRateLimited: () => Promise.resolve({ userId: "u1", role: "admin" }),
}));

import { updateArticle } from "../article";

describe("updateArticle — validation", () => {
  it("titre absent : refus en français, sans exception", async () => {
    const r = await updateArticle({ articleId: "a1", body: "x".repeat(60) } as never);
    expect(r.ok).toBe(false);
  });

  it("corps non textuel : refus sans exception", async () => {
    const r = await updateArticle({ articleId: "a1", title: "Titre", body: 42 } as never);
    expect(r.ok).toBe(false);
  });

  it("corps trop court : phrase précise", async () => {
    const r = await updateArticle({ articleId: "a1", title: "Titre", body: "court" });
    expect(r).toEqual({ ok: false, message: "Le corps est trop court (50 caractères minimum)." });
  });
});
