/**
 * `<title>` des guides et des actualités : même règle que le blog (#2769) —
 * jamais plus de 60 caractères quand le suffixe de marque seul est en cause.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

import { buildProductMetadata, titreGuideAvecLibelle } from "@/lib/seo";

const titreDe = (n: number) => "Audit IA " + "x".repeat(n - 9);

async function titreRendu(titre: string) {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: "/guides/exemple",
    title: titre,
    description: "Description d'exemple pour le titre affiché d'un guide.",
    ogType: "article",
  });
  const t = meta.title;
  return typeof t === "string" ? `${t} · Axion-IA.com` : (t as { absolute: string }).absolute;
}

describe("guides — libellé « · Guide Axion-IA.com »", () => {
  it("titre court : le libellé est conservé (≤ 60)", () => {
    expect(titreGuideAvecLibelle(titreDe(30))).toBe(`${titreDe(30)} · Guide Axion-IA.com`);
  });

  it("titre moyen (le libellé ferait dépasser 60) : titre seul, puis règle du blog", async () => {
    const t = titreDe(45);
    expect(titreGuideAvecLibelle(t)).toBe(t);
    expect((await titreRendu(titreGuideAvecLibelle(t))).length).toBeLessThanOrEqual(60);
  });

  it("jamais plus de 60 caractères de 1 à 60 caractères de titre", async () => {
    for (let n = 10; n <= 60; n++) {
      const rendu = await titreRendu(titreGuideAvecLibelle(titreDe(n)));
      expect(rendu.length, `titre de ${n}`).toBeLessThanOrEqual(60);
    }
  });
});

describe("actualités — la page ne précolle plus la marque", () => {
  it("le repli est le titre brut, la marque est ajoutée (ou non) par buildProductMetadata", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/app/[locale]/actualites/[slug]/page.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/t\.metaTitle \?\? `\$\{t\.title\} · Axion-IA.com`/);
    expect(src).toMatch(/title: t\.metaTitle \?\? t\.title,/);
  });

  it("titre brut de 54 caractères : rendu ≤ 60", async () => {
    expect((await titreRendu(titreDe(54))).length).toBeLessThanOrEqual(60);
  });
});

describe("guides — la page utilise le garde-fou", () => {
  it("generateMetadata passe par titreGuideAvecLibelle", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/app/[locale]/guides/[slug]/page.tsx"),
      "utf8",
    );
    expect(src).toContain("titreGuideAvecLibelle(guide.title)");
  });
});
