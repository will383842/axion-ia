/**
 * Adresses de la file de relecture et des campagnes : une valeur inconnue est
 * ignorée, une page hors bornes propose de revenir à la page 1.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { listReview, listCampaignsMock } = vi.hoisted(() => ({
  listReview: vi.fn(),
  listCampaignsMock: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: vi.fn(),
  rejectReview: vi.fn(),
  listReviewPaginated: (...a: unknown[]) => listReview(...a),
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  listCampaigns: (...a: unknown[]) => listCampaignsMock(...a),
  pauseCampaign: vi.fn(),
  resumeCampaign: vi.fn(),
  launchCampaign: vi.fn(),
  archiveCampaign: vi.fn(),
  unarchiveCampaign: vi.fn(),
  deleteCampaignPermanently: vi.fn(),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: vi.fn(async () => ({})),
}));

import { ReviewQueueListV2, lireFiltresReview } from "../review-queue/_v2/ReviewQueueListV2";
import { CoverageListV2, lireFiltresCoverage } from "../coverage/_v2/CoverageListV2";

describe("file de relecture : adresse", () => {
  it("statut inconnu → en attente", () => {
    expect(lireFiltresReview({ status: "zzz" }).status).toBe("pending");
  });
  it("page absurde → page 1", () => {
    expect(lireFiltresReview({ page: "abc" }).page).toBe(1);
    expect(lireFiltresReview({ page: "-3" }).page).toBe(1);
  });
  it("page hors bornes : écran « Cette page n'existe pas » et titre h1", async () => {
    listReview.mockResolvedValue({ rows: [], total: 3, page: 99999, totalPages: 1 });
    render(await ReviewQueueListV2({ adminPrefix: "a", searchParams: { page: "99999" } }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("File de relecture");
    expect(screen.getByText("Cette page n'existe pas.")).toBeTruthy();
    expect(screen.queryByText(/page 99999\/1/)).toBeNull();
    expect(screen.queryByText("Aucun contenu en revue.")).toBeNull();
  });
});

describe("campagnes de couverture : adresse", () => {
  it("statut, secteur et page inconnus sont ignorés", () => {
    expect(lireFiltresCoverage({ status: "zzz" }).status).toBeUndefined();
    expect(lireFiltresCoverage({ serviceSector: "zzz" }).sector).toBeUndefined();
    expect(lireFiltresCoverage({ page: "x" }).page).toBe(1);
  });
  it("une valeur valide est gardée", () => {
    expect(lireFiltresCoverage({ status: "paused", page: "2" })).toMatchObject({
      status: "paused",
      page: 2,
    });
  });
  it("statut inconnu : la liste est demandée sans ce filtre, titre h1 présent", async () => {
    listCampaignsMock.mockResolvedValue({
      rows: [],
      total: 0,
      page: 1,
      pageSize: 25,
      view: "active",
    });
    render(
      await CoverageListV2({ adminPrefix: "a", searchParams: { status: "zzz", view: "yyy" } }),
    );
    expect(listCampaignsMock).toHaveBeenCalledWith({ view: "active", page: 1 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Campagnes");
  });
  it("page hors bornes : propose de revenir à la page 1", async () => {
    listCampaignsMock.mockResolvedValue({
      rows: [],
      total: 30,
      page: 9,
      pageSize: 25,
      view: "active",
    });
    render(await CoverageListV2({ adminPrefix: "a", searchParams: { page: "9" } }));
    expect(screen.getByText("Cette page n'existe pas.")).toBeTruthy();
  });
});
