/**
 * R8 : les règles sont sorties de `next.config.ts` sans en changer une seule. La liste de référence est
 * celle relevée AVANT le déplacement ; un changement voulu de règle met aussi ce fichier à jour.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { declarationsNext } from "@/server/seo-pilotage/redirections-declarees";
import nextConfig from "../../../next.config";

const reference = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "regles-next.json"), "utf8"),
) as Array<{ source: string }>;

describe("règles de redirection (module commun)", () => {
  it("next.config sert la liste complète d'avant le déplacement, dans le même ordre", async () => {
    const regles = await nextConfig.redirects!();
    expect(JSON.parse(JSON.stringify(regles))).toEqual(reference);
  });

  it("la sonde lit les mêmes règles", () => {
    const d = declarationsNext();
    expect(d.sondables.length + d.nonSondees).toBe(reference.length);
    expect(d.sondables.map((x) => x.source)).toContain("/sitemap.xml");
  });
});
