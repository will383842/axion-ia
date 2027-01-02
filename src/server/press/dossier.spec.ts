// REFONTE-584 : le dossier de presse a sa lecture à lui et ne sort pas une seconde fois dans le kit média.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn(), findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { pressMediaAsset: { findMany: m.findMany, findFirst: m.findFirst } },
}));

import { getPublishedPressDossier, getPublishedPressMedia } from "./queries";

beforeEach(() => {
  vi.clearAllMocks();
  m.findMany.mockResolvedValue([]);
});

describe("dossier de presse : lecture", () => {
  it("le kit média ne demande jamais le dossier", async () => {
    await getPublishedPressMedia("fr");
    expect(m.findMany.mock.calls[0]![0].where).toMatchObject({ kind: { not: "press_dossier" } });
  });

  it("aucun dossier publié, ou table absente : null", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await getPublishedPressDossier("fr")).toBeNull();
    m.findFirst.mockRejectedValue(new Error("absent"));
    expect(await getPublishedPressDossier("fr")).toBeNull();
  });

  it("le dossier publié : titre, date, pages, poids, adresses", async () => {
    m.findFirst.mockResolvedValue({
      id: "d1",
      createdAt: new Date("2027-01-02T10:00:00Z"),
      pageCount: 12,
      fileSize: 1000,
      coverStoragePath: "/docs/c.jpg",
      translations: [{ title: "Dossier fictif" }],
    });
    expect(await getPublishedPressDossier("fr")).toEqual({
      id: "d1",
      title: "Dossier fictif",
      date: "2027-01-02",
      pageCount: 12,
      fileSize: 1000,
      fileUrl: "/api/presse/media/d1",
      coverUrl: "/api/presse/media/d1/couverture",
    });
    expect(m.findFirst.mock.calls[0]![0].where).toMatchObject({
      kind: "press_dossier",
      status: "published",
      deletedAt: null,
    });
  });
});

describe("dossier de presse : date affichée", () => {
  it("jour de Paris, pas jour UTC", async () => {
    m.findFirst.mockResolvedValue({
      id: "d1",
      createdAt: new Date("2027-01-02T23:30:00Z"),
      pageCount: null,
      fileSize: null,
      coverStoragePath: null,
      translations: [{ title: "Dossier fictif" }],
    });
    expect((await getPublishedPressDossier("fr"))?.date).toBe("2027-01-03");
  });
});
