// @vitest-environment jsdom
// Une reprise qui baisse le rythme doit le DIRE à l'écran, et le message doit rester visible après
// que la campagne est repassée « en cours » (le bouton « Reprendre » a alors disparu).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MESSAGE = "Reprise à 4 articles par jour au lieu de 10, pour tenir dans le plafond commun.";
const reprendre = vi.fn();
const lister = vi.fn();
const redirection = vi.fn();
const ajouter = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirection(url),
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  listCampaigns: (...a: unknown[]) => lister(...a),
  resumeCampaign: (...a: unknown[]) => reprendre(...a),
  pauseCampaign: vi.fn(),
  launchCampaign: vi.fn(),
  cancelCampaign: vi.fn(),
  incrementCampaignTarget: (...a: unknown[]) => ajouter(...a),
  archiveCampaign: vi.fn(),
  unarchiveCampaign: vi.fn(),
  deleteCampaignPermanently: vi.fn(),
}));

import { CoverageDetailV2 } from "../coverage/[id]/_v2/CoverageDetailV2";
import { CoverageListV2 } from "../coverage/_v2/CoverageListV2";

afterEach(cleanup);
beforeEach(() => {
  reprendre.mockReset().mockResolvedValue({ ok: true, message: MESSAGE });
  redirection.mockReset();
});

const campagne = (status: string) => ({
  id: "c1",
  name: "Camp",
  scope: "national",
  serviceSector: null,
  totalTargetCount: 10,
  status,
  createdAt: new Date("2026-12-01"),
  generatedCount: 2,
  publishedCount: 1,
  failedCount: 0,
  qualityImprovedCount: 0,
  anchorVilleSlugs: [],
  anchorDepartementCodes: [],
  anchorRegionSlugs: [],
  typeDistribution: {},
  audienceMix: {},
  searchIntentMix: null,
  estimatedCostUsd: null,
  estimatedDurationMinutes: null,
  startedAt: null,
  completedAt: null,
  archivedAt: null,
});

const bouton = () => screen.getByRole("button", { name: /^Reprendre/ });

describe("reprise au rythme réduit, ancien écran", () => {
  it("fiche : le message reste après le passage « en cours »", async () => {
    const vue = render(<CoverageDetailV2 campaign={campagne("paused")} adminPrefix="a" />);
    fireEvent.click(bouton());
    await waitFor(() => expect(screen.getByText(MESSAGE)).toBeTruthy());
    vue.rerender(<CoverageDetailV2 campaign={campagne("running")} adminPrefix="a" />);
    expect(screen.queryByRole("button", { name: /^Reprendre/ })).toBeNull();
    expect(screen.getByText(MESSAGE)).toBeTruthy();
  });

  const liste = async (status: string, view?: string) => {
    lister.mockResolvedValue({ rows: [campagne(status)], total: 1, page: 1, pageSize: 25 });
    return CoverageListV2({ adminPrefix: "a", searchParams: view ? { view } : {} });
  };

  it("liste : le message s'affiche et reste après le rafraîchissement", async () => {
    const vue = render(await liste("paused"));
    fireEvent.click(screen.getAllByRole("button", { name: "Reprendre cette campagne" })[0]!);
    await waitFor(() => expect(screen.getByText(MESSAGE)).toBeTruthy());
    vue.rerender(await liste("running"));
    expect(screen.getByText(MESSAGE)).toBeTruthy();
    expect(redirection).not.toHaveBeenCalled();
  });

  it("filtre de statut « En pause » : le message passe aussi par l'adresse", async () => {
    lister.mockResolvedValue({ rows: [campagne("paused")], total: 1, page: 1, pageSize: 25 });
    render(await CoverageListV2({ adminPrefix: "a", searchParams: { status: "paused" } }));
    fireEvent.click(screen.getAllByRole("button", { name: "Reprendre cette campagne" })[0]!);
    await waitFor(() =>
      expect(redirection).toHaveBeenCalledWith(
        "/fr/a/content-gen/coverage?status=paused&reprise=4-10",
      ),
    );
  });

  it("onglet « En pause » : la ligne disparaît, le message passe par l'adresse", async () => {
    render(await liste("paused", "paused"));
    fireEvent.click(screen.getAllByRole("button", { name: "Reprendre cette campagne" })[0]!);
    await waitFor(() =>
      expect(redirection).toHaveBeenCalledWith(
        "/fr/a/content-gen/coverage?view=paused&reprise=4-10",
      ),
    );
    cleanup();
    lister.mockResolvedValue({ rows: [], total: 0, page: 1, pageSize: 25 });
    render(
      await CoverageListV2({
        adminPrefix: "a",
        searchParams: { view: "paused", reprise: "4-10" },
      }),
    );
    expect(screen.getAllByRole("status").map((e) => e.textContent)).toContain(MESSAGE);
  });
});

describe("campagne à titres, ancien écran", () => {
  it("« Ajouter » refusé : le motif est écrit", async () => {
    ajouter.mockRejectedValue(new Error("campaign_titres_fixes"));
    const ajout = {
      ok: true as const,
      nombre: 5,
      totalAvant: 1,
      villeParVille: false,
      depassement: false,
      avertissement: {
        montants: "m",
        phrases: ["Montants"],
        estimeUsd: 1,
        maxUsd: 2,
        resteJourUsd: null,
        resteMoisUsd: null,
      },
    };
    render(<CoverageDetailV2 campaign={campagne("running")} adminPrefix="a" ajout={ajout} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Je confirme cette dépense" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter 5 articles" }));
    await waitFor(() =>
      expect(
        screen.getByText("Le nombre d'articles de cette campagne suit sa liste de titres."),
      ).toBeTruthy(),
    );
  });
});
