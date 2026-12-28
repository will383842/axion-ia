// « Ajouter des articles » sur la fiche : le nombre d'abord, puis les montants et la case.
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({}) }));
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

import { CoverageDetailV2 } from "../_v2/CoverageDetailV2";

const campaign = {
  id: "c1",
  name: "Essai",
  scope: "national",
  totalTargetCount: 100,
  status: "running",
  createdAt: new Date("2026-01-01T00:00:00Z"),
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
  estimatedCostUsd: null,
  estimatedDurationMinutes: null,
  startedAt: null,
  completedAt: null,
};

const rendre = (props: Record<string, unknown> = {}, champs: Record<string, unknown> = {}) => {
  const el = document.createElement("div");
  el.innerHTML = renderToStaticMarkup(
    <CoverageDetailV2 campaign={{ ...campaign, ...champs }} adminPrefix="gestion" {...props} />,
  );
  return el;
};

describe("fiche campagne : ajouter des articles", () => {
  it("le premier formulaire ne fait que demander le coût (aucune écriture)", () => {
    const el = rendre();
    const champ = el.querySelector('input[name="ajouter"]')!;
    expect(champ.closest("form")!.getAttribute("method")).toBe("get");
    expect(el.textContent).toContain("Voir le coût");
    expect(el.querySelector('input[name="confirmeDepense"]')).toBeNull();
  });

  it("montants, case obligatoire non cochée et champs comparés par le serveur", () => {
    const el = rendre({
      ajout: {
        ok: true,
        nombre: 50,
        depassement: true,
        avertissement: {
          montants: "50+100:75.00|150.00||",
          phrases: ["Coût estimé de l'ajout : 75 $.", "Coût maximal de l'ajout : 150 $."],
        },
      },
    });
    expect(el.textContent).toContain("Coût estimé de l'ajout : 75 $.");
    expect(el.textContent).toContain("peut dépasser le budget restant");
    const coche = el.querySelector<HTMLInputElement>('input[name="confirmeDepense"]')!;
    expect(coche.required).toBe(true);
    expect(coche.hasAttribute("checked")).toBe(false);
    expect(el.querySelector('input[name="montantsAffiches"]')!.getAttribute("value")).toBe(
      "50+100:75.00|150.00||",
    );
    expect(el.querySelector('input[name="delta"]')!.getAttribute("value")).toBe("50");
  });

  it("refus : le motif est affiché, sans case", () => {
    const el = rendre({ ajout: { ok: false, message: "Cette campagne est annulée." } });
    expect(el.textContent).toContain("Cette campagne est annulée.");
    expect(el.querySelector('input[name="confirmeDepense"]')).toBeNull();
  });

  it("après l'ajout : le nombre ajouté est confirmé", () => {
    expect(rendre({ ajoutes: 50 }).textContent).toContain("50 articles ajoutés.");
  });

  it("campagne archivée : pas de formulaire d'ajout", () => {
    const el = rendre({}, { archivedAt: new Date() });
    expect(el.querySelector('input[name="ajouter"]')).toBeNull();
  });
});
