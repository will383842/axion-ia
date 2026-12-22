/**
 * Page 404 : le title n'est plus doublé (audit GEO du 22/12/2026, S6).
 * `[locale]/layout.tsx` pose le gabarit « %s · Axion-IA.com » : la 404 servie n'écrit donc que « Page introuvable ».
 * La page servie est la version 2027 (clé « erreur ») : son title vient de `meta404_2027()`, branché par `not-found.tsx`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { meta404_2027 } from "@/app/maintenance/_v2027/meta-2027";
import { REFONTE } from "@/lib/refonte/pages";

const RACINE = resolve(__dirname, "../../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");

describe("page 404 : title", () => {
  const titre = meta404_2027().title as string;

  it("le title servi est « Page introuvable », sans marque ni partie anglaise", () => {
    expect(REFONTE.pages.erreur).toBe("nouvelle");
    expect(lire("src/app/[locale]/not-found.tsx")).toMatch(
      /export const metadata: Metadata = NOUVELLE_404 \? meta404_2027\(\)/,
    );
    expect(titre).toBe("Page introuvable");
  });

  it("le gabarit du layout ajoute la marque une seule fois : title servi de 30 à 60 caractères", () => {
    const gabarit = lire("src/app/[locale]/layout.tsx").match(/template:\s*"([^"]+)"/)?.[1] ?? "";
    expect(gabarit).toBe("%s · Axion-IA.com");
    const servi = gabarit.replace("%s", titre);
    expect(servi).toBe("Page introuvable · Axion-IA.com");
    expect(servi.match(/Axion-IA\.com/g)).toHaveLength(1);
    expect(servi.length).toBeGreaterThanOrEqual(30);
    expect(servi.length).toBeLessThanOrEqual(60);
  });
});
