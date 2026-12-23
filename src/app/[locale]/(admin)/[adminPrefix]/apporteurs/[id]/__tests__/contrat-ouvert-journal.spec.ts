// L'ouverture du contrat depuis la console laisse une trace au journal (comme les pièces).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ auth: vi.fn(), lire: vi.fn(), log: vi.fn() }));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: m.log } } }));
vi.mock("@/features/apporteurs-reseau/verification", () => ({ lireContratPdf: m.lire }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));

import { GET } from "../contrat/route";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const APP = "33333333-3333-4333-8333-333333333333";
const params = (id: string) => ({
  params: Promise.resolve({ locale: "fr", adminPrefix: "x", id }),
});

beforeEach(() => {
  vi.clearAllMocks();
  m.lire.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
});

describe("ouverture du contrat", () => {
  it("écrit une entrée apporteur_reseau.contrat_ouvert avec { quel, role }", async () => {
    m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
    const r = await GET(new Request("http://x/c?quel=signe"), params(APP));
    expect(r.status).toBe(200);
    expect(m.log).toHaveBeenCalledTimes(1);
    expect(m.log.mock.calls[0]![0].data).toMatchObject({
      adminUserId: ADMIN,
      action: "apporteur_reseau.contrat_ouvert",
      targetType: "apporteur_reseau",
      targetId: APP,
      changes: { quel: "signe", role: "admin" },
    });
  });

  it("rôle sans droit : message exact, aucune entrée", async () => {
    m.auth.mockResolvedValue({ user: { id: ADMIN, role: "student" } });
    const r = await GET(new Request("http://x/c"), params(APP));
    expect(r.status).toBe(403);
    expect(await r.text()).toBe(
      "Accès réservé à l'administration, à la qualité et au secrétariat.",
    );
    expect(m.log).not.toHaveBeenCalled();
  });
});
