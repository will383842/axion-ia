// @vitest-environment node
import { describe, expect, it } from "vitest";

import { construireArbre } from "..";
import { parcourir } from "../contraste";
import {
  NOMS_FORMATS,
  PART_VISUELLE_MIN,
  ZONE_SURE,
  ZONE_TEXTE,
  ZONE_VISUELLE,
  CANEVAS_PARTAGE,
  geometrie,
  partVisuelle,
} from "../formats";
import { TOUTES_LES_FIXTURES } from "../fixtures";

describe("jamais de texte seul : la zone visuelle couvre au moins 35 % de la surface", () => {
  it("canevas partagé : 1200 × 675, zone sûre 1200 × 630, texte 1100 × 560", () => {
    expect(CANEVAS_PARTAGE).toEqual({ l: 1200, h: 675 });
    expect(ZONE_SURE).toMatchObject({ l: 1200, h: 630 });
    expect(ZONE_TEXTE).toMatchObject({ l: 1100, h: 560 });
    expect(ZONE_TEXTE.y).toBeGreaterThanOrEqual(ZONE_SURE.y);
    expect(ZONE_TEXTE.y + ZONE_TEXTE.h).toBeLessThanOrEqual(ZONE_SURE.y + ZONE_SURE.h);
  });

  it("ZONE_VISUELLE ≥ 35 % du canevas", () => {
    expect(
      (ZONE_VISUELLE.l * ZONE_VISUELLE.h) / (CANEVAS_PARTAGE.l * CANEVAS_PARTAGE.h),
    ).toBeGreaterThanOrEqual(PART_VISUELLE_MIN);
  });

  it.each(NOMS_FORMATS)("format %s : visuel ≥ 35 %, texte et logo hors du visuel", (nom) => {
    const g = geometrie(nom);
    expect(partVisuelle(g)).toBeGreaterThanOrEqual(PART_VISUELLE_MIN);
    const dedans = (a: { x: number; y: number; l: number; h: number }) =>
      a.x < g.visuel.x + g.visuel.l &&
      a.x + a.l > g.visuel.x &&
      a.y < g.visuel.y + g.visuel.h &&
      a.y + a.h > g.visuel.y;
    expect(dedans(g.logo)).toBe(false);
    expect(dedans(g.texte)).toBe(false);
    expect(g.logo.x).toBeLessThan(g.l / 4);
    expect(g.logo.y).toBeLessThan(g.h / 4);
  });

  it("chaque fixture porte une zone visuelle de la bonne taille, et non vide, sur chaque format", async () => {
    for (const format of NOMS_FORMATS) {
      for (const f of TOUTES_LES_FIXTURES) {
        const { arbre, geo } = await construireArbre(f.role, f.donnees, format);
        const zones: Array<{ l: number; h: number; enfants: unknown }> = [];
        parcourir(arbre, (n) => {
          if (n.props?.["data-zone"] === "visuelle") {
            zones.push({
              l: Number(n.props.style?.width),
              h: Number(n.props.style?.height),
              enfants: n.props.children,
            });
          }
        });
        expect(zones, `${format}/${f.role}/${f.nom}`).toHaveLength(1);
        expect((zones[0]!.l * zones[0]!.h) / (geo.l * geo.h)).toBeGreaterThanOrEqual(
          PART_VISUELLE_MIN,
        );
        expect(zones[0]!.enfants).toBeTruthy();
      }
    }
  }, 60_000);
});
