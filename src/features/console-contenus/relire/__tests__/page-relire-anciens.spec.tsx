// @vitest-environment jsdom
// La vraie page « À relire » : anciens articles jamais publiés selon le rôle, et message de succès.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  journal: [] as Array<{ adminUserId: string; action: string; createdAt: Date; changes: unknown }>,
}));

const APPROUVEES = ["ancien", "recent"];
const retenues = (where: { jobId?: { notIn: string[] } }) =>
  APPROUVEES.filter((id) => !where.jobId?.notIn.includes(id));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: async () => [] },
    reviewQueue: {
      findMany: async (a: { where: { jobId?: { notIn: string[] } } }) =>
        retenues(a.where).map((id) => ({
          reviewedAt: new Date("2026-10-01T08:00:00Z"),
          job: {
            id,
            contentType: "blog_article",
            createdAt: new Date("2026-10-01T08:00:00Z"),
            outputJsonRaw: { title: `Approuvé ${id}` },
          },
        })),
      count: async (a: { where: { jobId?: { notIn: string[] } } }) => retenues(a.where).length + 10,
    },
    activityLog: {
      findMany: async (a: {
        where: { adminUserId: string; action: string; createdAt: { gte: Date } };
      }) =>
        h.journal.filter(
          (l) =>
            l.adminUserId === a.where.adminUserId &&
            l.action === a.where.action &&
            l.createdAt >= a.where.createdAt.gte,
        ),
    },
  },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/server/content-gen/config-store", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/config-store")>()),
  readContentGenConfigDirect: async (_k: string, d: unknown) => d,
}));
vi.mock("@/server/actions/content-gen/kill-switch", () => ({
  getKillSwitch: async () => ({ active: false }),
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  compterARelire: async () => 0,
  rafraichirCompteurs: vi.fn(),
}));
vi.mock("../panne", () => ({ lireEnPanne: async () => null, lirePagePanne: () => 1 }));
vi.mock("../actions", () => ({}));
vi.mock("../actions-retrait", () => ({ supprimerAnciensDepuisConsole: vi.fn() }));
vi.mock("@/server/content-gen/publication/retrait-jamais-publies", () => ({
  listerCandidatsRetrait: async () => ({
    lignes: [
      {
        reviewId: "r",
        jobId: "ancien",
        titre: "Vieux titre",
        type: "blog_article",
        date: new Date("2026-10-01T08:00:00Z"),
      },
    ],
    total: 1,
    jobIds: ["ancien"],
    empreinte: "e",
  }),
}));

import PageARelire from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/relire/page";

const rendre = async (searchParams: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await PageARelire({
      params: Promise.resolve({ adminPrefix: "px" }),
      searchParams: Promise.resolve(searchParams),
    }),
  );

beforeEach(() => {
  h.role = "admin";
  h.journal = [];
});

describe("anciens articles selon le rôle", () => {
  it.each(["admin", "super_admin"])(
    "%s : partie présente, fiches exclues, total juste",
    async (r) => {
      h.role = r;
      const html = await rendre();
      expect(html).toContain('id="titre-anciens"');
      expect(html).not.toContain("Approuvé ancien");
      expect(html).toContain("Approuvé recent");
      expect(html).toContain("1 affichés sur 11.");
    },
  );

  it("éditeur : partie absente, fiches présentes, total complet", async () => {
    h.role = "editor";
    const html = await rendre();
    expect(html).not.toContain('id="titre-anciens"');
    expect(html).toContain("Approuvé ancien");
    expect(html).toContain("Approuvé recent");
    expect(html).toContain("2 affichés sur 12.");
  });
});

describe("message « supprimés définitivement »", () => {
  const SUCCES = "Anciens articles supprimés définitivement";
  const ligne = (p: Partial<(typeof h.journal)[number]> = {}, nombre = 3) => ({
    adminUserId: "u1",
    action: "content-gen.jamais-publies.retrait",
    createdAt: new Date(Date.now() - 60_000),
    changes: { nombre, identifiants: [] },
    ...p,
  });

  it("affiché quand le journal porte ce retrait", async () => {
    h.journal = [ligne()];
    expect(await rendre({ supprimes: "3" })).toContain(`${SUCCES} : 3.`);
  });

  it.each([
    ["adresse écrite à la main", "999", []],
    ["aucune ligne au journal", "3", []],
    ["autre nombre", "4", [ligne()]],
    ["autre utilisateur", "3", [ligne({ adminUserId: "u2" })]],
    ["retrait de plus de dix minutes", "3", [ligne({ createdAt: new Date(Date.now() - 660_000) })]],
    ["plus de 200, même journalisé", "201", [ligne({}, 201)]],
    ["zéro", "0", [ligne({}, 0)]],
  ])("rien : %s", async (_, supprimes, journal) => {
    h.journal = journal;
    expect(await rendre({ supprimes })).not.toContain(SUCCES);
  });
});
