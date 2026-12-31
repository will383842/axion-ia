// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  findMany: vi.fn(),
  compter: vi.fn(),
}));

vi.mock("@/features/console-contenus/relire/relire.css", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findMany: h.findMany } } }));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: async () => ({}),
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  compterARelire: h.compter,
}));
vi.mock("@/features/console-contenus/relire/actions", () => ({
  approuverDepuisConsole: vi.fn(),
  ecarterDepuisConsole: vi.fn(),
  demanderModifsDepuisConsole: vi.fn(),
  publierQuandMemeDepuisConsole: vi.fn(),
  approuverEnForcantDepuisConsole: vi.fn(),
}));
vi.mock("@/features/console-contenus/relire/panne", () => ({
  lireEnPanne: async () => ({ indisponible: false, lignes: [], total: 0, page: 1, pages: 1 }),
  lirePagePanne: () => 1,
}));
vi.mock("@/features/console-contenus/relire/actions-panne", () => ({
  relancerDepuisConsole: vi.fn(),
}));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({
  SubmitButton: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
}));
vi.mock("@/components/admin/ui/ConfirmSubmitButton", () => ({
  ConfirmSubmitButton: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
}));

import { filtreARelire } from "@/features/console-contenus/compteurs-donnees";
import PageARelire from "../relire/page";

const job = (id: string) => ({
  id,
  createdAt: new Date(),
  completedAt: null,
  contentType: "pillar_page",
  anchorVilleSlug: null,
  qualityScore: 90,
  outputJsonRaw: { title: `T${id}`, bodyHtml: "<p>x</p>" },
  campaign: null,
  reviewQueue: { id: `r${id}`, status: "pending" },
});

describe("page « À relire »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.role = "admin";
  });

  it.each([
    ["admin", true],
    ["editor", true],
    ["reader", false],
    ["secretaire", false],
    ["responsable_qualite", false],
  ])("rôle %s : les boutons de décision suivent `requireAdmin`", async (role, attendus) => {
    h.role = role;
    h.findMany.mockResolvedValue([job("1")]);
    h.compter.mockResolvedValue(1);
    const html = renderToStaticMarkup(
      await PageARelire({
        params: Promise.resolve({ adminPrefix: "px" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(html.includes("Approuver")).toBe(attendus);
    expect(html.includes('name="motif"')).toBe(attendus);
  });

  it("lit avec le filtre de la pastille et affiche le décompte de compterARelire()", async () => {
    h.findMany.mockResolvedValue([job("1"), job("2")]);
    h.compter.mockResolvedValue(612); // plus que les 500 lues : le total vient du count
    const html = renderToStaticMarkup(
      await PageARelire({
        params: Promise.resolve({ adminPrefix: "px" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(h.findMany.mock.calls[0]?.[0].where).toEqual(filtreARelire());
    expect(html).toContain("Tous · 612");
  });

  it("lit errorMessage du job : la carte dit pourquoi la porte a retenu la fiche", async () => {
    h.findMany.mockResolvedValue([{ ...job("1"), errorMessage: "porte_a_corriger:B07,B11,B11c" }]);
    h.compter.mockResolvedValue(1);
    const html = renderToStaticMarkup(
      await PageARelire({
        params: Promise.resolve({ adminPrefix: "px" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(h.findMany.mock.calls[0]?.[0].select.errorMessage).toBe(true);
    expect(html).toContain("Retenue par la porte qualité.");
    expect(html).toContain(
      "B07 : l&#x27;article n&#x27;apporte pas assez d&#x27;éléments originaux",
    );
  });
});
