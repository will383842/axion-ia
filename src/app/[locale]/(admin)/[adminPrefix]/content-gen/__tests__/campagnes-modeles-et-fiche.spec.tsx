// Modèles de campagne (lecture seule, mots français) et coût estimé d'une campagne sans limite.
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/prisma", () => ({ prisma: { campaignTemplate: { findMany: async () => [] } } }));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  cancelCampaign: vi.fn(),
  incrementCampaignTarget: vi.fn(),
  launchCampaign: vi.fn(),
  pauseCampaign: vi.fn(),
  resumeCampaign: vi.fn(),
  archiveCampaign: vi.fn(),
  unarchiveCampaign: vi.fn(),
  deleteCampaignPermanently: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
}));

import { CampaignPresetsV2 } from "../coverage/presets/_v2/CampaignPresetsV2";
import { CoverageDetailV2 } from "../coverage/[id]/_v2/CoverageDetailV2";

async function presets(peutLancer: boolean): Promise<string> {
  return renderToStaticMarkup(await CampaignPresetsV2({ adminPrefix: "p", peutLancer }));
}

describe("modèles de campagne", () => {
  it("compte en lecture seule : aucun lien vers l'assistant", async () => {
    expect(await presets(false)).not.toContain("preset=");
    expect(await presets(true)).toContain("preset=");
  });
  it("ni mot anglais ni nom technique de type", async () => {
    const html = await presets(true);
    expect(html).not.toMatch(/wizard|un preset|pain_point_solution|case_study_local|faq_geo/);
  });
});

describe("fiche campagne : coût estimé", () => {
  const fiche = (durationMode: string): string =>
    renderToStaticMarkup(
      <CoverageDetailV2
        adminPrefix="p"
        campaign={
          {
            id: "c1",
            name: "Essai",
            scope: "ville",
            status: "running",
            totalTargetCount: 30,
            generatedCount: 0,
            publishedCount: 0,
            failedCount: 0,
            qualityImprovedCount: 0,
            anchorVilleSlugs: [],
            anchorDepartementCodes: [],
            anchorRegionSlugs: [],
            typeDistribution: {},
            audienceMix: {},
            searchIntentMix: null,
            durationMode,
            estimatedCostUsd: "45",
            estimatedDurationMinutes: null,
            createdAt: new Date("2026-12-01T00:00:00Z"),
            startedAt: null,
            completedAt: null,
          } as ComponentProps<typeof CoverageDetailV2>["campaign"]
        }
      />,
    );

  it("sans limite : le montant dit qu'il porte sur 30 jours", () => {
    expect(fiche("unlimited")).toContain("pour 30 jours (campagne sans limite)");
    expect(fiche("fixed")).not.toContain("pour 30 jours (campagne sans limite)");
  });
});
