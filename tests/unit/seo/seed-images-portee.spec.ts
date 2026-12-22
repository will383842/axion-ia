// @vitest-environment node
//
// Portée du semis : « nouvelles-seulement » ne touche aucune des 133 anciennes images.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  seed: (db: unknown, portee?: string) => Promise<void>;
  lirePortee: (env?: Record<string, string>, argv?: string[]) => string;
  lireToutesLesFiches: () => { slug: string }[];
};

function fauxClient() {
  const appels: string[] = [];
  const trace =
    (nom: string, retour: unknown = null) =>
    async () => {
      appels.push(nom);
      return retour;
    };
  return {
    appels,
    imageAsset: {
      upsert: trace("imageAsset.upsert", { id: "x" }),
      update: trace("imageAsset.update"),
      updateMany: trace("imageAsset.updateMany"),
      findUnique: trace("imageAsset.findUnique"),
      create: trace("imageAsset.create"),
    },
    imageAssetTranslation: {
      upsert: trace("translation.upsert", { id: "t" }),
      update: trace("translation.update"),
      updateMany: trace("translation.updateMany"),
      findUnique: trace("translation.findUnique"),
      create: trace("translation.create"),
    },
  };
}

describe("portée du semis", () => {
  it("nouvelles-seulement : aucun upsert/update, seules des créations", async () => {
    const db = fauxClient();
    await seed.seed(db, "nouvelles-seulement");
    expect(db.appels.filter((a) => /upsert|update/.test(a))).toEqual([]);
    expect(db.appels.filter((a) => a === "imageAsset.upsert")).toHaveLength(0);
    // Seules les fiches des lots sont lues (findUnique) : jamais une ancienne.
    expect(db.appels.filter((a) => a === "imageAsset.findUnique")).toHaveLength(
      seed.lireToutesLesFiches().length,
    );
  });

  it("toutes (défaut) : comportement inchangé, les anciennes sont upsertées", async () => {
    const db = fauxClient();
    await seed.seed(db);
    expect(db.appels.filter((a) => a === "imageAsset.upsert").length).toBeGreaterThan(100);
  });

  it("lit la portée de --portee= puis de l'environnement, défaut toutes, refuse le reste", () => {
    expect(seed.lirePortee({}, [])).toBe("toutes");
    expect(seed.lirePortee({ SEED_PORTEE: "nouvelles-seulement" }, [])).toBe("nouvelles-seulement");
    expect(seed.lirePortee({}, ["--portee=nouvelles-seulement"])).toBe("nouvelles-seulement");
    expect(() => seed.lirePortee({}, ["--portee=tout"])).toThrow(/portée inconnue/);
  });

  it("le workflow : entrée portee (défaut toutes), pas d'enrichissement ni de nettoyage disque", () => {
    const y = readFileSync(join(process.cwd(), ".github/workflows/image-bank-seed.yml"), "utf8");
    expect(y).toMatch(
      /portee:[\s\S]*?default: "toutes"[\s\S]*?options: \["toutes", "nouvelles-seulement", "maj-textes-lots"\]/,
    );
    expect(y).toMatch(
      /Libérer espace disque Hetzner\s*\n\s*if: inputs\.portee != 'nouvelles-seulement' && inputs\.portee != 'maj-textes-lots'/,
    );
    expect(y).toContain("--portee=$PORTEE");
    const gardes = y.match(
      /skip_enrich != 'true' && inputs\.portee != 'nouvelles-seulement' && inputs\.portee != 'maj-textes-lots'/g,
    );
    expect(gardes).toHaveLength(2);
  });
});
