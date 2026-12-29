// F162 : le bouton « Ouvrir » d'une campagne de la console mène à cette page de l'ancien admin ;
// elle doit offrir un retour visible vers la page campagnes de la console contenus.
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
  redirect: () => {
    throw new Error("redirect");
  },
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  getCampaign: async () => ({ id: "c1" }),
  cancelCampaign: vi.fn(),
  incrementCampaignTarget: vi.fn(),
  launchCampaign: vi.fn(),
  pauseCampaign: vi.fn(),
  resumeCampaign: vi.fn(),
}));
vi.mock("../_v2/CoverageDetailV2", () => ({ CoverageDetailV2: () => <div>detail</div> }));

import Page from "../page";

describe("coverage/[id] (ancien admin) : retour à la console contenus", () => {
  it("affiche un lien vers la page campagnes de la console", async () => {
    const el = await Page({ params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", id: "c1" }) });
    const html = renderToStaticMarkup(el);
    expect(html).toContain('href="/fr/gestion/contenus/campagnes"');
    expect(html).toContain("Retour à la console contenus");
  });
});
