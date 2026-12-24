/**
 * IMAGES-153 — les listes publiques ne lient plus aucune fiche `noindex` (`isGalleryPageIndexable`).
 * Base en mémoire qui applique le `id notIn` : liste ET total doivent suivre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { imageAsset: { findMany: bd.findMany, count: bd.count } },
}));

import { idsFichesNoindex } from "@/server/image-bank/fiches-noindex";
import { imageBankService } from "@/server/image-bank/services/image-bank.service";
import { getPressGalleryImages } from "@/server/press/queries";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";

const LONG = "Une description assez longue pour que la fiche soit indexable. ".repeat(3);

const ligne = (id: string, plus: object = {}, texte: object = {}) => ({
  id,
  module: "audits",
  targetCity: null,
  geoPlacename: null,
  translations: [{ slug: id, description: LONG, aiSummary: null, ...texte }],
  ...plus,
});

const LIGNES = [
  ligne("bonne"),
  ligne("texte-court", {}, { description: "trop court" }),
  ligne("ville-non-indexee", { module: "ville", targetCity: "Trifouillis" }),
  ligne("masquee", {}, { slug: IMAGES_MASQUEES[0]!.slug }),
];
const NOINDEX = ["texte-court", "ville-non-indexee", "masquee"];

type Where = { AND?: Array<{ id?: { notIn?: string[] } }> };
const filtrees = (where: Where) => {
  const hors = (where.AND ?? []).flatMap((c) => c.id?.notIn ?? []);
  return LIGNES.filter((l) => !hors.includes(l.id));
};

beforeEach(() => {
  bd.findMany.mockReset().mockImplementation(async (a: { select?: unknown; where: Where }) => {
    return a.select ? LIGNES : filtrees(a.where);
  });
  bd.count.mockReset().mockImplementation(async (a: { where: Where }) => filtrees(a.where).length);
});

describe("listes publiques sans fiche noindex", () => {
  it("la règle : texte court, ville non indexée et image cachée", async () => {
    expect(await idsFichesNoindex("fr")).toEqual(NOINDEX);
  });

  it("listGallery : ni dans la liste, ni dans le total et les pages", async () => {
    const r = await imageBankService.listGallery({ lang: "fr", pageSize: 1 });
    expect(r).toMatchObject({ total: 1, totalPages: 1 });
    expect(r.items.map((i) => i.id)).toContain("bonne");
  });

  it("aperçu presse", async () => {
    expect((await getPressGalleryImages("fr", 10)).map((i) => i.id)).toEqual(["bonne"]);
  });
});
