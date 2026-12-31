/**
 * Lot IMP-17 — la palette ⌘K suit le rail : « À traiter » y figure console V10 allumée, aucune
 * ancienne page apporteurs n'en sort (celles hors du rail gardent leur ligne via `parent`).
 */
import { describe, expect, it } from "vitest";

import { buildAdminNav } from "@/lib/admin-nav";

const P = "console";
const V10 = { pilotage: false, retours: false, challenges: false } as const;

describe("palette ⌘K et console V10 (IMP-17)", () => {
  it("éteinte : pas d'entrée « À traiter »", () => {
    expect(buildAdminNav(P).some((i) => i.href.endsWith("/apporteurs/a-traiter"))).toBe(false);
  });

  it("allumée : « À traiter » présente, anciennes pages apporteurs conservées", () => {
    const avant = buildAdminNav(P);
    const apres = buildAdminNav(P, { apporteursV10: V10 });
    expect(apres.some((i) => i.href === `/fr/${P}/apporteurs/a-traiter`)).toBe(true);
    const hrefsApres = new Set(apres.map((i) => i.href));
    const perdues = avant
      .filter((i) => i.group === "apporteurs" && !i.href.endsWith("/apporteurs/challenges"))
      .filter((i) => !hrefsApres.has(i.href));
    expect(perdues).toEqual([]);
  });

  it("la palette passe au SSOT la valeur reçue du layout", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const racine = join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]");
    expect(readFileSync(join(racine, "AdminCommandPalette.tsx"), "utf8")).toMatch(
      /buildAdminNav\(adminPrefix, \{ apporteursV10, emailsNonRanges, securite \}\)/,
    );
    // Lot 6-D : le layout ajoute au passage ce que le rôle peut ouvrir ; la même valeur sert au rail.
    const layout = readFileSync(join(racine, "layout.tsx"), "utf8");
    expect(layout).toMatch(/const entrees = entreesApporteursV10\(\);/);
    expect(layout).toMatch(/rubriqueOuverte: peutOuvrirRubriqueApporteurs\(roleSession\)/);
    expect(layout).toMatch(/apporteursV10=\{apporteursV10\}/);
  });
});
