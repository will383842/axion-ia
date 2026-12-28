// @vitest-environment node
/** Le badge et la consigne « ne notez rien » disparaissent dès que l'équipe a agi sur le dossier. */
import { describe, expect, it, vi } from "vitest";

const lire = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { jobApplication: { findUnique: lire }, activityLog: { create: vi.fn() } },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", role: "super_admin", name: "Admin" } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));

import { EVENEMENTS_VERIFICATION } from "@/lib/careers/antispam-non-verifie";
import { getApplicationDetailAction } from "../actions";

describe("fiche candidature — marque anti-spam", () => {
  it.each([
    ["jamais touchée", [{ authorId: null }], true],
    ["vérifiée par l'équipe", [{ authorId: null }, { authorId: "u1" }], false],
    ["jamais marquée", [], false],
  ])("🔴 %s", async (_nom, events, attendu) => {
    lire.mockResolvedValue({ id: "a1", events });
    expect((await getApplicationDetailAction("a1"))?.antispamNonVerifie).toBe(attendu);
    expect(lire.mock.calls.at(-1)![0].include.events).toEqual(EVENEMENTS_VERIFICATION);
  });
});
