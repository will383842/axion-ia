/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";

import { GET } from "./route";
import { dimensionsImage } from "@/lib/images/__tests__/aide";
import { segmentsDeLieu, tailleNomLieu } from "@/lib/images/roles/ville";
import { VILLES_CORE as VILLES } from "@/content/villes/core";

const appel = (slug: string) => GET(new Request("http://x"), { params: Promise.resolve({ slug }) });

describe("/api/og/ville/[slug]", () => {
  it("échauffement", async () => {
    await (await appel(VILLES[0]!.slug)).arrayBuffer();
  }, 30_000);

  it("rend une image 1200 × 675 pour une ville connue, sous 300 Ko", async () => {
    const r = await appel(VILLES[0]!.slug);
    expect(r.status).toBe(200);
    const octets = Buffer.from(await r.arrayBuffer());
    expect(octets.length).toBeLessThanOrEqual(300 * 1024);
    expect(await dimensionsImage(octets)).toEqual({ l: 1200, h: 675 });
  }, 15_000);

  it("404 pour un slug inconnu", async () => {
    expect((await appel("ville-qui-n-existe-pas")).status).toBe(404);
  });

  it("la ville la plus longue du catalogue rend toujours une carte ville", async () => {
    const longue = [...VILLES].sort((a, b) => b.nameFr.length - a.nameFr.length)[0]!;
    const r = await appel(longue.slug);
    expect(r.status).toBe(200);
  }, 15_000);
});

describe("nom de ville : celui du catalogue", () => {
  it("la page ville et la route par chemin donnent le même nom (« Saint-Étienne »)", async () => {
    const { carteDuChemin } = await import("@/lib/seo/carte-par-chemin");
    const c = carteDuChemin(["implantations", "auvergne-rhone-alpes", "saint-etienne"]);
    expect((c.donnees as { ville: string }).ville).toBe("Saint-Étienne");
  });
});

describe("nom de lieu très long", () => {
  const nom = "Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson";
  it("se coupe après les tirets", () => {
    expect(segmentsDeLieu(nom).join("")).toBe(nom);
    expect(segmentsDeLieu(nom).length).toBeGreaterThan(4);
  });
  it("garde une taille lisible (≥ 30 px) dans la colonne de texte", () => {
    expect(tailleNomLieu(nom, 560, 260, 84, 30)).toBeGreaterThanOrEqual(30);
    expect(tailleNomLieu("Lyon", 560, 260, 84, 30)).toBe(84);
  });
});
