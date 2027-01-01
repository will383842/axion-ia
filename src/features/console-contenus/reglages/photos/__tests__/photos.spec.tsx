// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const prisma = vi.hoisted(() => ({ imageAsset: { findMany: vi.fn(), count: vi.fn() } }));
const compter = vi.hoisted(() => vi.fn());
const run = vi.hoisted(() => vi.fn());
const rafraichirCompteurs = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/images/backfill-hero", () => ({
  countHeroBackfillTargets: compter,
}));
vi.mock("@/server/actions/content-gen/hero-backfill", () => ({ runHeroBackfill: run }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs,
}));

import PagePhotos from "../../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/photos/page";
import { poserPhotos } from "../actions";

async function rendre(role = "admin") {
  auth.mockResolvedValue({ user: { role } });
  return render(await PagePhotos({ params: Promise.resolve({ adminPrefix: "pfx-essai" }) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { role: "admin" } });
  prisma.imageAsset.count.mockResolvedValue(1240);
  prisma.imageAsset.findMany.mockResolvedValue([
    {
      id: "i1",
      thumbnailPath: "/image-bank/i1/thumb.webp",
      filePath: "/image-bank/i1/lg.webp",
      photographerName: "Camille",
      copyrightHolder: "Axion-IA",
      translations: [{ alt: "Un atelier" }],
    },
  ]);
  compter.mockResolvedValue(3);
});
afterEach(cleanup);

describe("page Photos", () => {
  it("vignettes avec crédit, total, articles sans photo et bouton", async () => {
    await rendre();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Un atelier" })).toBeTruthy();
    expect(screen.getByText("Photo : Camille")).toBeTruthy();
    expect(screen.getByText(/1.240 photos en banque/)).toBeTruthy();
    expect(screen.getByText("3 articles en ligne sans photo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Poser les photos" })).toBeTruthy();
    expect(prisma.imageAsset.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 24 }));
    expect(run).not.toHaveBeenCalled();
  });

  it("panne : « indisponible », jamais 0 ni bouton", async () => {
    prisma.imageAsset.findMany.mockRejectedValue(new Error("base"));
    prisma.imageAsset.count.mockRejectedValue(new Error("base"));
    compter.mockRejectedValue(new Error("base"));
    await rendre();
    expect(screen.getByText("Nombre indisponible.")).toBeTruthy();
    expect(screen.getByText(/Les photos sont indisponibles/)).toBeTruthy();
    expect(screen.queryByText(/0 photo/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("vide : aucune photo, rien à poser", async () => {
    prisma.imageAsset.findMany.mockResolvedValue([]);
    compter.mockResolvedValue(0);
    await rendre();
    expect(screen.getByText(/Aucune photo en banque/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("poser : aucune photo remplacée, compte rendu et rafraîchissement", async () => {
    run.mockResolvedValue({ updated: 2, skipped: 1, remaining: 1 });
    const r = await poserPhotos();
    expect(run).toHaveBeenCalledWith({ replaceBank: false });
    expect(r).toEqual({
      ok: true,
      message:
        "2 articles avec une nouvelle photo, 1 sans photo trouvée. Il en reste 1 sans photo.",
    });
    expect(rafraichirCompteurs).toHaveBeenCalled();
  });

  it("refus lisible ; un lecteur ne pose rien", async () => {
    run.mockResolvedValue({ error: "UNSPLASH_ACCESS_KEY absente côté serveur" });
    expect(await poserPhotos()).toEqual({
      ok: false,
      message: "La banque de photos Unsplash n’est pas branchée sur le serveur.",
    });
    run.mockClear();
    auth.mockResolvedValue({ user: { role: "reader" } });
    expect((await poserPhotos()).ok).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
  });
});
