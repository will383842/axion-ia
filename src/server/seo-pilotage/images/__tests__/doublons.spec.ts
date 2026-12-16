import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { distanceHamming, rapportDoublons } from "../doublons";

async function image(r: number, g: number, b: number) {
  return sharp({ create: { width: 64, height: 64, channels: 3, background: { r, g, b } } })
    .png()
    .toBuffer();
}

async function* fichiersSource(dossier: string): AsyncGenerator<string> {
  for (const e of await readdir(dossier, { withFileTypes: true })) {
    const p = join(dossier, e.name);
    if (e.isDirectory()) {
      if (e.name !== "__tests__") yield* fichiersSource(p);
    } else if (/\.(tsx?|json)$/.test(e.name)) yield p;
  }
}

describe("doublons de la banque d'images", () => {
  it("repère deux fichiers identiques et une orpheline, sans rien supprimer", async () => {
    const racine = await mkdtemp(join(tmpdir(), "banque-"));
    await mkdir(join(racine, "illustrations"));
    const a = await image(200, 40, 40);
    await writeFile(join(racine, "illustrations", "a.png"), a);
    await writeFile(join(racine, "illustrations", "b.png"), a);
    const rapport = await rapportDoublons(
      racine,
      "illustrations",
      new Set(["/illustrations/a.png"]),
    );
    expect(rapport.fichiers).toBe(2);
    expect(rapport.groupes).toEqual([
      { type: "exact", chemins: ["/illustrations/a.png", "/illustrations/b.png"] },
    ]);
    expect(rapport.orphelines).toEqual(["/illustrations/b.png"]);
    expect((await readdir(join(racine, "illustrations"))).length).toBe(2);
  });

  it("distance de Hamming", () => {
    expect(distanceHamming("ff", "ff")).toBe(0);
    expect(distanceHamming("0f", "00")).toBe(4);
  });
});

describe("portrait du fondateur : une seule URL", () => {
  it("le nouveau fichier existe et plus aucune référence à l'ancien .avif dans src", async () => {
    const racine = join(__dirname, "../../../../..");
    await expect(
      readFile(
        join(racine, "public/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif"),
      ),
    ).resolves.toBeDefined();
    const fautifs: string[] = [];
    for await (const p of fichiersSource(join(racine, "src"))) {
      if ((await readFile(p, "utf8")).includes("home-founder-william.avif")) fautifs.push(p);
    }
    expect(fautifs).toEqual([]);
  });
});
