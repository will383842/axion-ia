/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  exiger: vi.fn(),
  auth: vi.fn(),
  updateMany: vi.fn(),
  evCreate: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    m.redirect(u);
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamPagePost: { updateMany: m.updateMany },
    teamMemberEvent: { create: m.evCreate },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(prisma),
  };
  return { prisma };
});

import { marquerPostRetireAction } from "../collaborateurs";

const ID = "11111111-1111-4111-8111-111111111111";
const POST = "22222222-2222-4222-8222-222222222222";
const form = (o: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    id: ID,
    postId: POST,
    locale: "fr",
    adminPrefix: "gestion",
    ...o,
  }))
    fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.updateMany.mockResolvedValue({ count: 1 });
});

describe("marquerPostRetireAction", () => {
  it.each([[null], [{ user: { id: "u", role: "secretaire" } }], [{ user: { role: "admin" } }]])(
    "rôle vérifié : refus sans rien écrire (%j)",
    async (session) => {
      m.auth.mockResolvedValue(session);
      await expect(marquerPostRetireAction(form())).rejects.toThrow("forbidden");
      expect(m.updateMany).not.toHaveBeenCalled();
      expect(m.evCreate).not.toHaveBeenCalled();
    },
  );

  it("écrit la date et l'auteur, une ligne au journal, puis revient à la fiche", async () => {
    await expect(marquerPostRetireAction(form())).rejects.toThrow("NEXT_REDIRECT");
    const q = m.updateMany.mock.calls[0]![0];
    expect(q.where).toEqual({ id: POST, memberId: ID, etat: "publie", retireAMainLe: null });
    expect(q.data.retireAMainLe).toBeInstanceOf(Date);
    expect(q.data.retireAMainPar).toBe("admin-1");
    expect(m.evCreate).toHaveBeenCalledWith({
      data: { memberId: ID, action: "post_retire_a_la_main", actor: "admin-1" },
    });
    expect(m.redirect).toHaveBeenCalledWith(`/fr/gestion/collaborateurs/${ID}?posts=ok`);
  });

  it("déjà coché (aucune ligne touchée) : pas de second journal", async () => {
    m.updateMany.mockResolvedValue({ count: 0 });
    await expect(marquerPostRetireAction(form())).rejects.toThrow("NEXT_REDIRECT");
    expect(m.evCreate).not.toHaveBeenCalled();
  });

  it("identifiants et préfixe invalides refusés", async () => {
    await expect(marquerPostRetireAction(form({ postId: "x" }))).rejects.toThrow();
    await expect(marquerPostRetireAction(form({ id: "x" }))).rejects.toThrow();
    await expect(marquerPostRetireAction(form({ adminPrefix: "//evil.com" }))).rejects.toThrow();
    expect(m.updateMany).not.toHaveBeenCalled();
  });
});
