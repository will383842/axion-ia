/** Layout de la console : la pastille reçoit le droit « contrats » des seuls administrateurs. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin", compter: vi.fn() }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "police" }) }));
vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { email: "a@exemple.fr", role: h.role } }),
  signOut: async () => undefined,
}));
vi.mock("@/lib/prefixe-admin", () => ({
  prefixeAdminAttendu: () => "p",
  segmentConsole: () => "p",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    { get: () => new Proxy({}, { get: (_, m) => async () => (m === "count" ? 0 : []) }) },
  ),
}));
vi.mock("@/server/admin/apporteurs-nav-counts", () => ({
  APPORTEURS_NAV_VIDES: { presentations: 0, propositions: 0, pieces: 0, virements: 0 },
  compterApporteursNav: h.compter,
}));
vi.mock("@/server/qualiopi/formateurs-independants/etats-entree", () => ({
  lireEtatsEntree: async () => ({}),
}));
vi.mock("@/server/actions/content-gen/jobs", () => ({ getFailedJobsCount: async () => 0 }));

import AdminLayout from "../../layout";

beforeEach(() => {
  h.compter.mockReset().mockResolvedValue({});
});

describe.each([
  ["super_admin", true],
  ["admin", true],
  ["responsable_qualite", false],
  ["secretaire", false],
  ["editor", false],
  ["reader", false],
])("rôle %s", (role, contrats) => {
  it(`pastille avec contrats : ${contrats}`, async () => {
    h.role = role;
    await AdminLayout({
      children: null,
      params: Promise.resolve({ locale: "fr", adminPrefix: "p" }),
    });
    expect(h.compter.mock.calls[0]![1]).toEqual({ contrats });
  });
});
