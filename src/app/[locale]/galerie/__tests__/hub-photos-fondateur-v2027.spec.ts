// @vitest-environment node
/**
 * Hub et listes de la galerie : les photos du fondateur « hors Google » n'y figurent pas, que la
 * refonte (clé `galerie`) soit allumée ou éteinte. Les deux versions du hub lisent les mêmes
 * requêtes : le filtre `SANS_IMAGES_MASQUEES` (hub-contenu) les exclut, et la branche v2027
 * est dans la même fonction que l'ancienne, donc après ce filtre.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SANS_IMAGES_MASQUEES,
  SANS_PHOTOS_FONDATEUR_HORS_GOOGLE,
} from "@/lib/galerie/sans-masquees";
import { PREFIXES_PHOTOS_FONDATEUR } from "@/content/galerie/photos-fondateur-hors-google";

const dossier = join(process.cwd(), "src/app/[locale]/galerie");
const lire = (f: string) => readFileSync(join(dossier, f), "utf8");

describe("hub galerie : photos du fondateur exclues", () => {
  it.each(PREFIXES_PHOTOS_FONDATEUR)("le filtre du hub exclut le préfixe %s", (prefixe) => {
    const json = JSON.stringify(SANS_IMAGES_MASQUEES);
    expect(json).toContain(prefixe);
    expect(JSON.stringify(SANS_PHOTOS_FONDATEUR_HORS_GOOGLE)).toContain(prefixe);
  });

  it("la requête du hub applique le filtre avant les deux versions (allumée et éteinte)", () => {
    const page = lire("page.tsx");
    const filtre = page.indexOf("SANS_IMAGES_MASQUEES,");
    const branches = [
      ...page.matchAll(/pageNouvelle\("galerie", locale\)\) \{\s*const \{ CorpsGalerie2027 \}/g),
    ];
    expect(filtre).toBeGreaterThan(0);
    expect(branches.length).toBe(2);
    // Les images passées à `CorpsGalerie2027` viennent de la requête filtrée ou de `vitrinesDe`.
    expect(page).toContain("const vitrinesDe");
    expect(page).toContain("images={imagesHub}");
  });

  it("la version v2027 ne lit aucune image hors des données reçues", () => {
    for (const f of ["_v2027/Corps.tsx", "_v2027/commun.tsx"]) {
      expect(lire(f)).not.toMatch(/prisma|imageAsset|williams-jullin/);
    }
  });
});
