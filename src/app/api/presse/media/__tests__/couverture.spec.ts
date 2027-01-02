// REFONTE-585 : la couverture n'est servie que pour un dossier publié et non supprimé.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ ligne: { status: "published", deletedAt: null as Date | null } }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    pressMediaAsset: {
      // Applique le filtre demandé, comme la base.
      findFirst: async ({ where }: { where: { status?: string; deletedAt?: null } }) => {
        if (where.status !== undefined && where.status !== m.ligne.status) return null;
        if (where.deletedAt === null && m.ligne.deletedAt !== null) return null;
        return { coverStoragePath: "/docs/c.jpg", coverFormat: "jpg" };
      },
    },
  },
}));
vi.mock("@/server/console-documents/storage", () => ({
  readConsoleDoc: async () => Buffer.from([0xff, 0xd8, 0xff]),
}));

import { GET } from "../[id]/couverture/route";

const appel = () => GET(new Request("http://test/"), { params: Promise.resolve({ id: "d1" }) });

beforeEach(() => {
  m.ligne = { status: "published", deletedAt: null };
});

describe("route de couverture", () => {
  it("publié : l'image", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
  });

  it("brouillon ou supprimé : 404", async () => {
    m.ligne.status = "draft";
    expect((await appel()).status).toBe(404);
    m.ligne = { status: "published", deletedAt: new Date() };
    expect((await appel()).status).toBe(404);
  });
});
