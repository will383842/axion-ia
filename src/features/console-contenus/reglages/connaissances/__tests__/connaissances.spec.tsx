// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({ knowledgeEntry: { count: vi.fn(), findMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/features/console-contenus/reglages/mots-cles/mots-cles.css", () => ({}));
vi.mock("@/features/console-contenus/reglages/connaissances/connaissances.css", () => ({}));

import Page from "../../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/connaissances/page";
import { texteLisible } from "../texte";

async function rendre(sp: Record<string, string> = {}) {
  return render(
    await Page({
      params: Promise.resolve({ adminPrefix: "pfx-essai" }),
      searchParams: Promise.resolve(sp),
    }),
  );
}

beforeEach(() => {
  prisma.knowledgeEntry.count.mockReset().mockResolvedValue(1);
  prisma.knowledgeEntry.findMany.mockReset().mockResolvedValue([
    {
      id: "k1",
      slug: "devis",
      translations: [
        { title: "Les devis", bodyText: null, body: "<p>Un devis &amp; un suivi.</p>" },
      ],
    },
  ]);
});
afterEach(cleanup);

describe("réglages › connaissances", () => {
  it("fiches publiées, texte déplié sur place, aucun lien vers l'ancien écran", async () => {
    const { container } = await rendre({ q: "devis" });
    expect(prisma.knowledgeEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 50,
        where: expect.objectContaining({ status: "published", deletedAt: null }),
      }),
    );
    expect(screen.getByText("Un devis & un suivi.").closest("details")).toBeTruthy();
    const liens = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(liens).toEqual(["/fr/pfx-essai/contenus/reglages"]);
  });

  it("vide et panne", async () => {
    prisma.knowledgeEntry.count.mockResolvedValue(0);
    prisma.knowledgeEntry.findMany.mockResolvedValue([]);
    await rendre();
    expect(screen.getByText("Aucune fiche publiée pour le moment.")).toBeTruthy();
    cleanup();
    prisma.knowledgeEntry.count.mockRejectedValue(new Error("base"));
    await rendre();
    expect(screen.getByText(/Liste indisponible/)).toBeTruthy();
  });

  it("texte brut préféré au HTML", () => {
    expect(texteLisible("  brut ", "<p>autre</p>")).toBe("brut");
    expect(texteLisible(null, "<p>a</p><p>b</p>")).toBe("a\nb");
  });
});
