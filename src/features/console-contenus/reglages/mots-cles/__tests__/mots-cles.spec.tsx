// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({ keyword: { count: vi.fn(), findMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/features/console-contenus/reglages/mots-cles/mots-cles.css", () => ({}));

import Page from "../../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/mots-cles/page";

const P = "pfx-essai";
async function rendre(sp: Record<string, string> = {}) {
  return render(
    await Page({
      params: Promise.resolve({ adminPrefix: P }),
      searchParams: Promise.resolve(sp),
    }),
  );
}

beforeEach(() => {
  prisma.keyword.count.mockReset().mockResolvedValue(120);
  prisma.keyword.findMany
    .mockReset()
    .mockResolvedValue([
      { id: "1", term: "audit ia pme", urlCible: null, searchVolume: null, usageCount: 2 },
    ]);
});
afterEach(cleanup);

describe("réglages › mots-clés", () => {
  it("colonnes, volume « inconnu », aucune écriture possible", async () => {
    await rendre();
    expect(screen.getAllByRole("columnheader")).toHaveLength(4);
    expect(screen.getByText("inconnu")).toBeTruthy();
    expect(screen.getByRole("button").textContent).toBe("Chercher");
  });

  it("50 par page, recherche gardée dans les liens", async () => {
    await rendre({ q: " audit ", page: "2" });
    expect(prisma.keyword.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 50,
        take: 50,
        where: { term: { contains: "audit", mode: "insensitive" } },
      }),
    );
    expect(screen.getByRole("link", { name: "Suivant →" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/reglages/mots-cles?q=audit&page=3`,
    );
  });

  it("vide et panne", async () => {
    prisma.keyword.count.mockResolvedValue(0);
    prisma.keyword.findMany.mockResolvedValue([]);
    await rendre();
    expect(screen.getByText("Aucun mot-clé pour le moment.")).toBeTruthy();
    cleanup();
    prisma.keyword.count.mockRejectedValue(new Error("base"));
    await rendre({ page: "abc" });
    expect(screen.getByText(/Liste indisponible/)).toBeTruthy();
  });
});
