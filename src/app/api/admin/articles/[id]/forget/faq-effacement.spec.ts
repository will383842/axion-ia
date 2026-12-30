/**
 * Effacer définitivement un article ne remet pas ses questions en ligne : la clé étrangère passe à
 * vide à la suppression, et une question sans article passe pour une saisie à la main.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  gestes: [] as string[],
  faqUpdate: vi.fn(),
  purge: vi.fn(async (_chemins: string[], ..._r: unknown[]) => ({ cheminsRevalides: [] })),
}));
const geste = (nom: string) => async () => {
  h.gestes.push(nom);
  return { count: 1 };
};

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@axion-ia.com", role: "super_admin" } }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: async () => ({
        id: "art-1",
        status: "archived",
        translations: [{ slug: "s", locale: "fr" }],
      }),
      delete: () => geste("article.delete")(),
    },
    fAQ: {
      findMany: async () => [{ slug: "s-question" }],
      updateMany: (a: unknown) => {
        h.faqUpdate(a);
        return geste("faq.archiver")();
      },
    },
    generationProvenance: { findMany: async () => [], deleteMany: () => geste("prov")() },
    generationProvenanceArchive: { createMany: () => geste("archive")() },
    contentGenJob: { updateMany: () => geste("job")() },
    reviewQueue: { deleteMany: () => geste("revue")() },
    // Comme Prisma : les opérations du tableau sont jouées dans l'ordre.
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: async () => undefined }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: h.purge }));

import { DELETE } from "./route";

describe("effacement définitif : les questions tirées de l'article restent cachées", () => {
  it("archivées dans la transaction, avant la suppression, puis la FAQ est rafraîchie", async () => {
    const rep = await DELETE({} as never, { params: Promise.resolve({ id: "art-1" }) });
    expect(rep.status).toBe(200);
    expect(h.faqUpdate).toHaveBeenCalledWith({
      where: { parentArticleId: "art-1", status: "published" },
      data: { status: "archived" },
    });
    expect(h.gestes.indexOf("faq.archiver")).toBeGreaterThanOrEqual(0);
    expect(h.gestes.indexOf("faq.archiver")).toBeLessThan(h.gestes.indexOf("article.delete"));
    expect(h.purge.mock.calls.flatMap((c) => c[0])).toEqual(
      expect.arrayContaining(["/fr/faq", "/fr/faq/s-question"]),
    );
  });

  it("script des pages villes (jamais exécuté ici) : même archivage, avant la suppression", () => {
    const source = readFileSync("src/scripts/delete-landing-ville-articles.ts", "utf8");
    const archivage = source.indexOf("tx.fAQ.updateMany");
    expect(archivage).toBeGreaterThan(-1);
    expect(archivage).toBeLessThan(source.indexOf("tx.article.deleteMany"));
  });
});
