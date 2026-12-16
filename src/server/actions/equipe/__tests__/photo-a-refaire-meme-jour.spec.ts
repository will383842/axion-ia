/**
 * @vitest-environment node
 */
// B6b : « Photo à refaire » après des précisions parties le même jour → l'e-mail #3 est retardé au lendemain 9 h.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  tm: { findUnique: vi.fn(), updateMany: vi.fn() },
  ev: { create: vi.fn() },
  ap: { findUnique: vi.fn() },
  log: { findFirst: vi.fn() },
  envoyer: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (typeof v === "string" ? v.replace(/^enc:/, "") : v),
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyerPhotoARefaire: m.envoyer }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    apporteurReseau: m.ap,
    emailLog: m.log,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { photoARefaire } from "../photo-apporteur";

const ID = "11111111-1111-4111-8111-111111111111";
const APPORTEUR = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.tm.findUnique.mockResolvedValue({
    id: ID,
    slug: "claire-69",
    status: "a_valider",
    firstName: "Claire",
    photoKind: "reelle",
    photoUrl256: "/api/equipe/photo/x/256",
    photoEtat: "a_valider",
    apporteurReseauId: APPORTEUR,
    erasureRequestedAt: null,
  });
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
  m.ap.findUnique.mockResolvedValue({ email: "enc:claire@exemple.test" });
  m.log.findFirst.mockResolvedValue(null);
  m.envoyer.mockResolvedValue("envoye");
});

describe("photoARefaire : un seul e-mail par jour", () => {
  it("#4 parti aujourd'hui → #3 retardé, résultat « demain »", async () => {
    m.log.findFirst.mockResolvedValue({ id: "log-4" });
    const r = await photoARefaire(ID, "nette");
    expect(r).toEqual({ ok: true, courriel: "demain" });
    expect(m.log.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          template: "apporteur-page-precisions",
          entityId: APPORTEUR,
        }),
      }),
    );
    expect(m.envoyer.mock.calls[0]![0].delaiMs).toBeGreaterThan(0);
  });

  it("aucun #4 aujourd'hui → comportement d'avant : envoi immédiat, « envoye »", async () => {
    const r = await photoARefaire(ID, "nette");
    expect(r).toEqual({ ok: true, courriel: "envoye" });
    expect(m.envoyer.mock.calls[0]![0].delaiMs).toBeUndefined();
  });
});
