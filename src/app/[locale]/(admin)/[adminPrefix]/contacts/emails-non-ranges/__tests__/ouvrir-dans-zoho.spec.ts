// @vitest-environment node
/** « Ouvrir dans Zoho » : droits refaits sur la route, ouverture tracée, aucun appel à Zoho. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role?: string } },
  findFirst: vi.fn(),
  create: vi.fn(),
  hors: null as Response | null,
}));
vi.mock("@/auth", () => ({ auth: async () => m.session }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "192.0.2.1" }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => m.hors }));
vi.mock("@/lib/prisma", () => ({
  prisma: { emailNonRange: { findFirst: m.findFirst }, activityLog: { create: m.create } },
}));

import { GET } from "../[id]/ouvrir/route";

const ID = "11111111-1111-4111-8111-111111111111";
const appeler = (id = ID) =>
  GET(new Request("https://exemple.test/"), {
    params: Promise.resolve({ locale: "fr", adminPrefix: "p", id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  m.hors = null;
  m.session = { user: { id: "u1", role: "secretaire" } };
  m.findFirst.mockResolvedValue({ zohoMessageId: "42/é", dossier: "reception" });
});

describe("ouvrir dans Zoho", () => {
  it("sans session 401, rôle fermé 403, hors console : refus — jamais de lecture", async () => {
    m.session = null;
    expect((await appeler()).status).toBe(401);
    for (const role of ["reader", "editor"]) {
      m.session = { user: { id: "u1", role } };
      expect((await appeler()).status).toBe(403);
    }
    m.hors = new Response(null, { status: 404 });
    expect((await appeler()).status).toBe(404);
    expect(m.findFirst).not.toHaveBeenCalled();
  });
  it("redirige vers le message et trace l'ouverture", async () => {
    const r = await appeler();
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(
      "https://mail.zoho.eu/zm/#mail/folder/inbox/p/42%2F%C3%A9",
    );
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(m.create.mock.calls[0]![0].data).toMatchObject({
      adminUserId: "u1",
      targetType: "EmailNonRange",
      targetId: ID,
    });
  });
  it("un message du spam s'ouvre dans le dossier spam", async () => {
    m.findFirst.mockResolvedValue({ zohoMessageId: "7", dossier: "spam" });
    expect((await appeler()).headers.get("location")).toContain("/folder/spam/p/7");
  });
  it("secrétaire : la catégorie réservée et les lignes à l'écart sont introuvables", async () => {
    m.findFirst.mockResolvedValue(null);
    expect((await appeler()).status).toBe(404);
    const { where } = m.findFirst.mock.calls[0]![0];
    expect(where.categorie.in).not.toContain("dpo-handicap");
    expect(where.ecarteLe).toBeNull();
    expect(m.create).not.toHaveBeenCalled();
    expect((await appeler("x")).status).toBe(404);
  });
  it("un journal en panne ne prive pas du message", async () => {
    m.create.mockRejectedValue(new Error("panne"));
    expect((await appeler()).status).toBe(302);
  });
});
