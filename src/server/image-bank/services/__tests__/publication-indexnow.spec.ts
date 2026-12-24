// @vitest-environment node
/** La publication n'envoie à IndexNow qu'une page indexable ; elle publie dans tous les cas. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  update: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  add: vi.fn(async () => undefined),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { update: bd.update },
    imageAsset: { updateMany: bd.updateMany, findUnique: bd.findUnique },
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ contentIndexNowQueue: { add: bd.add } }));
vi.mock("@/server/seo-pilotage/controle-publication/planifier", () => ({
  planifierControlePublication: vi.fn(),
}));

import { imageBankService } from "../image-bank.service";

const CACHEE = "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre";
const VISIBLE = "axion-ia-audit-ia-entreprise-prete-intelligence-artificielle-banniere";
const TEXTE = "Une description assez longue pour que la page mérite d'être indexée. ".repeat(3);

async function publier(slug: string, lang: "fr" | "en" = "fr", description = TEXTE) {
  bd.update.mockResolvedValue({ slug, description, aiSummary: null });
  return imageBankService.publish("img-1", lang);
}

beforeEach(() => {
  bd.add.mockClear();
  bd.findUnique.mockReset();
  bd.findUnique.mockResolvedValue({ module: "audits", targetCity: null, geoPlacename: null });
});

describe("publication d'une image et IndexNow", () => {
  it("envoie une page indexable", async () => {
    await publier(VISIBLE);
    expect(bd.add).toHaveBeenCalledWith(`indexnow-image-${VISIBLE}`, {
      urls: [expect.stringMatching(`/fr/galerie/${VISIBLE}$`)],
      origin: "image-bank-publish",
    });
  });

  it.each([
    ["une image cachée", () => publier(CACHEE)],
    ["une page sans texte", () => publier(VISIBLE, "fr", "court")],
    ["une page anglaise", () => publier(VISIBLE, "en")],
    [
      "une ville non indexée",
      () => {
        bd.findUnique.mockResolvedValue({
          module: "ville",
          targetCity: "Ville-Inconnue",
          geoPlacename: null,
        });
        return publier(VISIBLE);
      },
    ],
    [
      "une lecture de l'image en échec",
      () => {
        bd.findUnique.mockRejectedValue(new Error("base"));
        return publier(VISIBLE);
      },
    ],
  ])("n'envoie pas %s, mais publie", async (_nom, jouer) => {
    await expect(jouer()).resolves.toMatchObject({ description: expect.any(String) });
    expect(bd.add).not.toHaveBeenCalled();
  });
});
