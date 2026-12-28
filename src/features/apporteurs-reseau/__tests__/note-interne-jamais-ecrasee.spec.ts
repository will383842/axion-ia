// Recette 99, N5 : deux personnes sur la même note. La seconde est prévenue, rien n'est écrasé.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ note: null as string | null }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      updateMany: async (q: {
        where: { noteInterne?: string; OR?: { noteInterne: string | null }[] };
        data: { noteInterne: string | null };
      }) => {
        const vue = q.where.OR
          ? q.where.OR.some((c) => c.noteInterne === h.note)
          : q.where.noteInterne === h.note;
        if (!vue) return { count: 0 };
        h.note = q.data.noteInterne;
        return { count: 1 };
      },
    },
  },
}));

import { enregistrerNoteAction } from "../actions-apporteurs";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

describe("note interne : prévenir, ne jamais écraser en silence", () => {
  it("la seconde personne, partie de la même note, est refusée et la première reste", async () => {
    const a = await enregistrerNoteAction({ apporteurId: ID, note: "de A", noteLue: null });
    const b = await enregistrerNoteAction({ apporteurId: ID, note: "de B", noteLue: null });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(false);
    expect(b.message).toContain("modifiée depuis l'ouverture");
    expect(h.note).toBe("de A");
  });
  it("partie de la note actuelle, l'écriture passe, effacement compris", async () => {
    const r = await enregistrerNoteAction({ apporteurId: ID, note: "", noteLue: "de A" });
    expect(r.ok).toBe(true);
    expect(h.note).toBeNull();
  });
});
