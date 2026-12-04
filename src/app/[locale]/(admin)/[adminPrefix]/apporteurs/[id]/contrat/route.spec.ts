// @vitest-environment node
// Ouverture du contrat par la console : droit par rôle + trace au journal d'audit (sans contenu).
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ session: null as unknown, log: vi.fn(), pdf: vi.fn() }));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/features/apporteurs-reseau/verification", () => ({ lireContratPdf: d.pdf }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: d.log } } }));

import { GET } from "./route";

const ID = "33333333-3333-4333-8333-333333333333";
const USER = "11111111-1111-4111-8111-111111111111";
const appeler = () =>
  GET(new Request("https://x.test/c?quel=signe"), {
    params: Promise.resolve({ locale: "fr", adminPrefix: "a", id: ID }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  d.pdf.mockResolvedValue(Buffer.from("%PDF-CONTENU-DU-CONTRAT"));
});

describe("contrat d'apporteur ouvert depuis la console", () => {
  it.each(["responsable_qualite", "secretaire", "admin", "super_admin"])(
    "%s : ouvert, et une ligne d'audit est écrite",
    async (role) => {
      d.session = { user: { id: USER, role } };
      expect((await appeler()).status).toBe(200);
      expect(d.log).toHaveBeenCalledTimes(1);
      const data = d.log.mock.calls[0]![0].data;
      expect(data).toMatchObject({
        adminUserId: USER,
        action: "apporteur_reseau.contrat_ouvert",
        targetType: "apporteur_reseau",
        targetId: ID,
        changes: { quel: "signe", role },
      });
      expect(JSON.stringify(data)).not.toContain("CONTENU-DU-CONTRAT");
    },
  );

  it("rôle sans droit : 403, aucune trace", async () => {
    d.session = { user: { id: USER, role: "reader" } };
    expect((await appeler()).status).toBe(403);
    expect(d.log).not.toHaveBeenCalled();
  });
});
