/** « À traiter » : la pastille du menu est la somme de l'écran, et l'en-tête replié ne la double pas. */
import { describe, expect, it } from "vitest";

import { anciennete } from "@/components/admin/apporteurs/v10/ListeATraiter";
import { agregerBadges } from "@/components/admin/ui/badge-rollup";
import { badgeApporteurs } from "@/components/admin/ui/badges-apporteurs";
import { totalDeLEcran } from "@/server/admin/apporteurs-complement-a-traiter";
import {
  CLES_FILES_A_TRAITER,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

const compteurs = Object.fromEntries(
  CLES_FILES_A_TRAITER.map((cle) => [cle, { cle, compte: 1, filtre: "" }]),
) as unknown as CompteursATraiter;
const pages = [
  "/apporteurs/a-traiter",
  "/apporteurs",
  "/apporteurs/entreprises",
  "/apporteurs/commissions",
];
const bulle = (aTraiter?: number) =>
  agregerBadges(
    pages
      .map((p) =>
        badgeApporteurs(`/b${p}`, "/b", {
          presentations: 2,
          pieces: 1,
          virements: 1,
          ...(aTraiter === undefined ? {} : { aTraiter }),
        }),
      )
      .filter((b) => b !== null),
  )?.count;

describe("pastille « À traiter »", () => {
  it("somme les files et les lignes ajoutées ; une lecture en panne ne compte pas", () => {
    expect(totalDeLEcran(compteurs, [{ nombre: 5 }, { nombre: null }])).toBe(11);
  });
  it("en-tête replié : le total seul console V10 allumée, la somme d'avant éteinte", () => {
    expect(bulle(11)).toBe(11);
    expect(bulle()).toBe(4);
  });
  it("chaque geste a son délai", () => {
    const maintenant = new Date("2026-12-20T12:00:00Z");
    const ilYA = (j: number) => new Date(maintenant.getTime() - j * 86_400_000);
    expect(anciennete(ilYA(12), maintenant, 30)).not.toContain("en retard");
    expect(anciennete(ilYA(31), maintenant, 30)).toContain("en retard");
    expect(anciennete(ilYA(4), maintenant)).toContain("en retard");
  });
});
