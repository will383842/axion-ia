// @vitest-environment node
/** Lot S-4 : la ligne « Infographies » dans les deux routes, rien d'ajouté quand il n'y a pas de page. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ligneMaison } from "../../../tests/unit/epingles/fixtures-affichage";

vi.mock("@/lib/seo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/seo")>();
  return { ...actual, SITE_URL: "https://axion-ia.com" };
});
const h = vi.hoisted(() => ({ lignes: [] as unknown[] }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/app/_llms/blog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/blog")>();
  return { ...actual, articlesBlogPourLlms: async () => [] };
});
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/app/_llms/images-phares", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/images-phares")>();
  return { ...actual, imagesPharesPourLlms: async () => actual.IMAGES_PHARES };
});
vi.mock("@/server/epingles/sitemap", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/epingles/sitemap")>();
  return { ...actual, lireEpinglesPourSitemap: async () => h.lignes };
});

import { GET as getLlms } from "../llms.txt/route";
import { GET as getLlmsFull } from "../llms-full.txt/route";

const LIGNE = "- [Infographies](https://axion-ia.com/sitemaps/images-fr.xml)";

describe("llms.txt et llms-full.txt : ligne « Infographies »", () => {
  beforeEach(() => {
    h.lignes = [];
  });

  it("aucune épingle : ni ligne ni titre", async () => {
    for (const get of [getLlms, getLlmsFull]) {
      const t = await (await get()).text();
      expect(t).not.toContain("Infographies");
    }
  }, 60_000);

  it("une page portant une épingle : la ligne y figure, avec la page et le plan des images", async () => {
    h.lignes = [ligneMaison()];
    for (const get of [getLlms, getLlmsFull]) {
      const t = await (await get()).text();
      expect(t).toContain(LIGNE);
      expect(t).toContain("(https://axion-ia.com/fr/secteurs/btp_immobilier)");
      expect(t.match(/Infographies\]/g)).toHaveLength(1);
    }
  }, 60_000);

  it("plafond de llms.txt respecté avec la ligne la plus longue", async () => {
    h.lignes = Array.from({ length: 9 }, (_, i) =>
      ligneMaison({
        visuelId: `vis_${i}`,
        chemin: `/fr/implementation/${["agents", "chatbot", "crm-erp", "documents", "ia-custom", "integrations", "no-code", "processus", "structuration"][i]}`,
      }),
    );
    expect((await (await getLlms()).text()).length).toBeLessThan(19500);
  }, 60_000);
});
