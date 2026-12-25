/**
 * IMAGES-171 — une note à 0 ou absente veut dire « pas encore notée » (l'import pose 0), jamais « mauvaise ».
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const agregat = vi.hoisted(() => ({ appels: [] as Array<{ where: unknown }>, moyenne: null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      count: vi.fn(async () => 0),
      findMany: vi.fn(async () => []),
      aggregate: vi.fn(async (args: { where: unknown }) => {
        agregat.appels.push(args);
        return { _avg: { seoScore: agregat.moyenne } };
      }),
    },
  },
}));
vi.mock("@/server/auth/garde-page", () => ({ gardePage: async () => ({ autorise: true }) }));
vi.mock("@/components/admin/ui/AccesRefuse", () => ({ AccesRefuse: () => null }));
vi.mock("@/components/admin/image-bank/ImageReviewActions", () => ({
  ImageReviewActions: () => null,
}));

import { OverviewV2 } from "../_v2/OverviewV2";
import { LibraryV2 } from "../library/_v2/LibraryV2";
import { ImageDetailV2 } from "../library/[id]/_v2/ImageDetailV2";
import { QualityV2 } from "../quality/_v2/QualityV2";
import ImageBankOverviewPage from "../page";

const image = (seoScore: number | null) => ({
  id: "i1",
  slug: "image-1",
  module: "logo",
  subModule: null,
  seoScore,
  embedCount: 0,
  downloadCount: 0,
  width: 1200,
  height: 675,
  thumbSrc: null,
  lqipDataUri: null,
  publishedAt: null,
  fileFormat: "webp",
  licenseType: "cc-by-4.0",
  copyrightHolder: "Axion IA SAS",
  sourceType: "photo",
  aiModel: null,
  requiresHumanReview: true,
  requiresHumanTaxonomy: false,
  tags: [],
  translations: [{ id: 1, languageCode: "fr", title: "Titre", alt: "alt", isPublished: true }],
});
const tranche = { page: 1, totalPages: 1, skip: 0, debut: 1, fin: 1 };

const ECRANS = {
  "vue d'ensemble": (s: number | null) => (
    <OverviewV2
      locale="fr"
      adminPrefix="c"
      base="/b"
      totalCount={1}
      publishedCount={0}
      pendingReviewCount={0}
      avgSeoScore={90}
      recentImages={[image(s)]}
      topEmbedded={[]}
    />
  ),
  bibliothèque: (s: number | null) => (
    <LibraryV2
      base="/b"
      status={undefined}
      module={undefined}
      total={1}
      tranche={tranche}
      images={[image(s)]}
    />
  ),
  "fiche détail": (s: number | null) => (
    <ImageDetailV2 base="/b" image={image(s)} titleDisplay="Titre" />
  ),
  qualité: (s: number | null) => <QualityV2 base="/b" images={[image(s)]} />,
} as const;

afterEach(cleanup);

describe.each(Object.entries(ECRANS))("%s", (_nom, ecran) => {
  it.each([null, 0])("note %s : « pas encore notée », aucun score", (score) => {
    render(ecran(score));
    expect(document.body.textContent).toMatch(/pas encore notée/i);
    expect(document.body.textContent).not.toMatch(/score (0|\?)/i);
  });

  it("un vrai score, même bas, reste affiché", () => {
    render(ecran(12));
    expect(document.body.textContent).toMatch(/score 12/i);
    expect(document.body.textContent).not.toMatch(/pas encore notée/i);
  });
});

describe("score SEO moyen", () => {
  const afficher = async () =>
    render(
      await ImageBankOverviewPage({ params: Promise.resolve({ locale: "fr", adminPrefix: "c" }) }),
    );

  it("ne moyenne que les images notées, et dit quand il n'y en a aucune", async () => {
    agregat.moyenne = null;
    await afficher();
    expect(agregat.appels.at(-1)?.where).toMatchObject({ seoScore: { gt: 0 } });
    expect(screen.getByText("Aucune note")).toBeTruthy();
    expect(document.body.textContent).not.toContain("0/100");
  });

  it("garde l'affichage d'une vraie moyenne", async () => {
    agregat.moyenne = 63.5 as never;
    await afficher();
    expect(screen.getByText("64/100")).toBeTruthy();
  });
});
