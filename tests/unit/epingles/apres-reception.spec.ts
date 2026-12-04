import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { epingleReception: { deleteMany: vi.fn() } } }));
vi.mock("@/lib/indexnow", () => ({ submitToIndexNow: vi.fn() }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: vi.fn() }));

import {
  AGE_MAX_NONCES_MS,
  apresReception,
  cheminsImagesDe,
  etiquetteEpingles,
  SITEMAP_IMAGES_FR,
  type EffetEpingle,
} from "@/server/epingles/apres-reception";

const ID = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const ANCIEN = {
  id: ID,
  slug: `ia-btp-chiffrage-chantier-${ID.slice(0, 8)}`,
  fileHash: "ab".repeat(32),
};

function deps() {
  return {
    revalidateTag: vi.fn(),
    revalidatePath: vi.fn(),
    purgerEdge: vi.fn(async () => undefined),
    purgerImages: vi.fn(async () => undefined),
    purgerNonces: vi.fn(async () => undefined),
    indexNow: vi.fn(async () => ({ accepted: true })) as never,
    cleIndexNow: "cle",
    siteUrl: "https://axion-ia.com/",
    maintenant: () => 1_800_000_000_000,
  };
}
const effet = (o: Partial<EffetEpingle> = {}): EffetEpingle => ({
  type: "publication",
  visuelId: "vis_0b8e1234",
  chemins: ["/fr/roi", "/fr/roi", "/fr/secteurs/btp_immobilier"],
  ...o,
});

describe("apresReception", () => {
  it("revalide étiquette et chemin de CHAQUE chemin (sans doublon), plus le plan d'images", async () => {
    const d = deps();
    const r = await apresReception(effet(), d);
    expect(r.erreurs).toEqual([]);
    expect(d.revalidateTag.mock.calls.map((c) => c[0])).toEqual([
      etiquetteEpingles("/fr/roi"),
      etiquetteEpingles("/fr/secteurs/btp_immobilier"),
    ]);
    expect(d.revalidatePath.mock.calls.map((c) => c[0])).toEqual([
      "/fr/roi",
      "/fr/secteurs/btp_immobilier",
      SITEMAP_IMAGES_FR,
    ]);
  });
  it("purge l'edge après l'invalidation de l'origine, sur les mêmes adresses", async () => {
    const d = deps();
    const ordre: string[] = [];
    d.revalidatePath.mockImplementation(() => ordre.push("origine"));
    d.purgerEdge.mockImplementation(async () => {
      ordre.push("edge");
    });
    await apresReception(effet(), d);
    expect(ordre.at(-1)).toBe("edge");
    expect(ordre.indexOf("origine")).toBeLessThan(ordre.indexOf("edge"));
    expect(d.purgerEdge).toHaveBeenCalledWith([
      "/fr/roi",
      "/fr/secteurs/btp_immobilier",
      SITEMAP_IMAGES_FR,
    ]);
  });
  it("IndexNow : pages en URL absolues ; jamais sur un retrait ni sans clé", async () => {
    const d = deps();
    await apresReception(effet(), d);
    expect(d.indexNow).toHaveBeenCalledWith("axion-ia.com", "cle", [
      "https://axion-ia.com/fr/roi",
      "https://axion-ia.com/fr/secteurs/btp_immobilier",
    ]);
    const d2 = deps();
    await apresReception(effet({ type: "retrait" }), d2);
    expect(d2.indexNow).not.toHaveBeenCalled();
    const d3 = { ...deps(), cleIndexNow: undefined };
    await apresReception(effet(), d3);
    expect(d3.indexNow).not.toHaveBeenCalled();
  });
  it("purge les nonces de plus de 7 jours", async () => {
    const d = deps();
    await apresReception(effet(), d);
    expect(d.purgerNonces).toHaveBeenCalledWith(new Date(1_800_000_000_000 - AGE_MAX_NONCES_MS));
  });
  it("une étape en échec est journalisée, jamais remontée, et n'arrête pas les suivantes", async () => {
    const d = deps();
    d.revalidateTag.mockImplementation(() => {
      throw new Error("tag");
    });
    d.purgerEdge.mockRejectedValue(new Error("cloudflare"));
    d.indexNow = vi.fn(async () => ({ accepted: false })) as never;
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await apresReception(effet(), d);
    expect(r.erreurs).toEqual(["revalidateTag", "purgerEdge", "indexnow"]);
    expect(d.revalidatePath).toHaveBeenCalled();
    expect(d.purgerNonces).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledTimes(3);
    spy.mockRestore();
  });
  it("retrait ou remplacement : purge les URL d'image de l'ancien asset, avec et sans ?v=", async () => {
    const d = deps();
    await apresReception(effet({ type: "retrait", imagesARetirer: [ANCIEN] }), d);
    expect(d.purgerImages).toHaveBeenCalledTimes(1);
    const urls = (d.purgerImages.mock.calls[0] as unknown as [string[]])[0];
    const v = "ab".repeat(6);
    for (const f of [
      "image-md.webp",
      "ia-btp-chiffrage-chantier-md.webp",
      "image-xl.webp",
      "image-lg.avif",
      "thumb.webp",
      "ia-btp-chiffrage-chantier-thumb.webp",
    ]) {
      expect(urls, f).toContain(`/image-bank/${ID}/${f}`);
      expect(urls, f).toContain(`/image-bank/${ID}/${f}?v=${v}`);
    }
    expect(urls.length).toBeLessThanOrEqual(30);
  });
  it("sans image retirée, aucune purge d'image", async () => {
    const d = deps();
    await apresReception(effet(), d);
    expect(d.purgerImages).not.toHaveBeenCalled();
  });
  it("cheminsImagesDe : sans empreinte, uniquement les adresses nues", () => {
    const urls = cheminsImagesDe({ ...ANCIEN, fileHash: null });
    expect(urls.some((u) => u.includes("?v="))).toBe(false);
    expect(urls).toContain(`/image-bank/${ID}/image-md.webp`);
  });
});
